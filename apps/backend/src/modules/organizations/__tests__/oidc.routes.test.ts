import { afterEach, describe, expect, it, vi } from "vitest";
import { env } from "cloudflare:workers";
import { ulid } from "ulid";
import type { Env } from "../../../types";
import { app } from "../../../index";
import { signAccessToken } from "../../accounts";

const encoder = new TextEncoder();
function b64(bytes:Uint8Array) {
  let binary="";
  for(const byte of bytes)binary+=String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");
}
function jsonPart(value:unknown){return b64(encoder.encode(JSON.stringify(value)));}
async function idToken(privateKey:CryptoKey,nonce:string) {
  const header=jsonPart({alg:"RS256",typ:"JWT",kid:"enterprise-test-key"});
  const payload=jsonPart({
    iss:"https://idp.example.com",aud:"amal-enterprise-test-client",sub:"enterprise-subject-001",
    exp:Math.floor(Date.now()/1000)+300,iat:Math.floor(Date.now()/1000),nonce,
    email:"owner@example.invalid",email_verified:true,name:"Enterprise Owner",
  });
  const input=`${header}.${payload}`;
  const signature=await crypto.subtle.sign("RSASSA-PKCS1-v1_5",privateKey,encoder.encode(input));
  return `${input}.${b64(new Uint8Array(signature))}`;
}

const encryptionKey=b64(Uint8Array.from({length:32},(_,index)=>index+11));
const workerEnv:Env={
  DB:env.DB,APP_ENV:"test",
  JWT_SECRET:"oidc-route-test-secret-32-characters-minimum",
  AUTH_PEPPER:"oidc-route-test-pepper-32-characters-minimum",
  CORS_ALLOWED_ORIGINS:"https://amal-core.pages.dev",
  OIDC_ENCRYPTION_KEY:encryptionKey,
  OIDC_CALLBACK_URL:"https://api.amal.example.com/api/v1/organizations/oidc/callback",
  OIDC_RETURN_URL:"https://amal-core.pages.dev/auth/oidc/callback",
};

async function createOwner(){
  const id=ulid(),now=Date.now();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO users(id,phone,email,display_name,status,created_at,updated_at) VALUES(?,NULL,?,?, 'active',?,?)")
      .bind(id,`${id}@example.invalid`,"OIDC test owner",now,now),
    env.DB.prepare("INSERT INTO user_roles(user_id,role,assigned_at) VALUES(?,'customer',?)").bind(id,now),
  ]);
  const access=await signAccessToken(id,["customer"],workerEnv.JWT_SECRET,now);
  return {id,token:access.token};
}
function api(path:string,method:string,token?:string,body?:unknown,headers:Record<string,string>={}) {
  return app.request(path,{
    method,redirect:"manual",
    headers:{"Content-Type":"application/json",...(token?{Authorization:`Bearer ${token}`}:{}),...headers},
    ...(body===undefined?{}:{body:JSON.stringify(body)}),
  },workerEnv);
}

describe("Organization OIDC routes",()=>{
  afterEach(()=>vi.unstubAllGlobals());

  it("links an existing member identity, then signs in with PKCE and a one-time Core handoff",async()=>{
    const owner=await createOwner();
    const created=await api("/api/v1/organizations","POST",owner.token,{
      name:"OIDC integration organization",slug:`oidc-${owner.id.toLowerCase()}`,
    });
    expect(created.status).toBe(201);
    const org=await created.json() as {id:string};

    const keyPair=await crypto.subtle.generateKey({
      name:"RSASSA-PKCS1-v1_5",modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:"SHA-256",
    },true,["sign","verify"]);
    const jwk=await crypto.subtle.exportKey("jwk",keyPair.publicKey) as JsonWebKey & {kid:string;alg:string;use:string};
    jwk.kid="enterprise-test-key";jwk.alg="RS256";jwk.use="sig";
    const discovery={
      issuer:"https://idp.example.com",
      authorization_endpoint:"https://idp.example.com/authorize",
      token_endpoint:"https://idp.example.com/token",
      jwks_uri:"https://idp.example.com/keys",
    };
    let currentNonce="";
    const fetchMock=vi.fn(async(input:RequestInfo|URL)=>{
      const url=String(input);
      if(url.endsWith("/.well-known/openid-configuration"))return new Response(JSON.stringify(discovery),{status:200});
      if(url.endsWith("/token"))return new Response(JSON.stringify({id_token:await idToken(keyPair.privateKey,currentNonce)}),{status:200});
      if(url.endsWith("/keys"))return new Response(JSON.stringify({keys:[jwk]}),{status:200});
      return new Response("not found",{status:404});
    });
    vi.stubGlobal("fetch",fetchMock);

    const providerResponse=await api(`/api/v1/organizations/${org.id}/oidc/providers`,"POST",owner.token,{
      issuer:"https://idp.example.com",clientId:"amal-enterprise-test-client",clientSecret:"provider-secret",
    });
    expect(providerResponse.status).toBe(201);
    const provider=await providerResponse.json() as {id:string;enabled:boolean};
    expect(provider.enabled).toBe(false);
    const enable=await api(`/api/v1/organizations/${org.id}/oidc/providers/${provider.id}`,"PATCH",owner.token,{enabled:true});
    expect(enable.status).toBe(200);

    const linkStart=await api(`/api/v1/organizations/${org.id}/oidc/${provider.id}/link`,"POST",owner.token,{});
    expect(linkStart.status).toBe(302);
    const linkUrl=new URL(linkStart.headers.get("Location")!);
    currentNonce=linkUrl.searchParams.get("nonce")!;
    const linked=await api(`/api/v1/organizations/oidc/callback?state=${encodeURIComponent(linkUrl.searchParams.get("state")!)}&code=link-code`,"GET");
    expect(linked.status).toBe(302);
    expect(new URL(linked.headers.get("Location")!).searchParams.get("oidc")).toBe("linked");
    const identity=await env.DB.prepare("SELECT user_id FROM external_identities WHERE issuer=? AND subject=?")
      .bind("https://idp.example.com","enterprise-subject-001").first<{user_id:string}>();
    expect(identity?.user_id).toBe(owner.id);

    const loginStart=await api(`/api/v1/organizations/oidc/start/${org.id}/${provider.id}`,"GET");
    expect(loginStart.status).toBe(302);
    const loginUrl=new URL(loginStart.headers.get("Location")!);
    currentNonce=loginUrl.searchParams.get("nonce")!;
    const loggedIn=await api(`/api/v1/organizations/oidc/callback?state=${encodeURIComponent(loginUrl.searchParams.get("state")!)}&code=login-code`,"GET");
    expect(loggedIn.status).toBe(302);
    const returnUrl=new URL(loggedIn.headers.get("Location")!);
    const code=returnUrl.searchParams.get("code");
    expect(code).toBeTruthy();

    const exchange=await api("/api/v1/accounts/handoff/exchange","POST",undefined,{code},{
      Origin:"https://amal-core.pages.dev",
    });
    expect(exchange.status).toBe(200);
    const session=await exchange.json() as {user:{id:string;roles:string[]};accessToken:string;refreshToken?:string};
    expect(session.user.id).toBe(owner.id);
    expect(session.user.roles).toEqual(["customer"]);
    expect(session.accessToken).toBeTruthy();
    expect(session.refreshToken).toBeUndefined();
    expect(exchange.headers.get("Set-Cookie")).toContain("HttpOnly");
    expect(exchange.headers.get("Set-Cookie")).toContain("amal_refresh=");
  },30_000);
  it("atomically caps concurrent OIDC authorization starts at twenty per IP window",async()=>{
    const owner=await createOwner();
    const created=await api("/api/v1/organizations","POST",owner.token,{
      name:"OIDC rate limit organization",slug:`oidc-rate-${owner.id.toLowerCase()}`,
    });
    expect(created.status).toBe(201);
    const organization=await created.json() as {id:string};
    vi.stubGlobal("fetch",vi.fn(async(input:RequestInfo|URL)=>{
      const url=String(input);
      if(url.endsWith("/.well-known/openid-configuration"))return new Response(JSON.stringify({
        issuer:"https://idp.example.com",
        authorization_endpoint:"https://idp.example.com/authorize",
        token_endpoint:"https://idp.example.com/token",
        jwks_uri:"https://idp.example.com/keys",
      }),{status:200});
      return new Response("not found",{status:404});
    }));
    const providerResponse=await api(`/api/v1/organizations/${organization.id}/oidc/providers`,"POST",owner.token,{
      issuer:"https://idp.example.com",clientId:"oidc-rate-client",clientSecret:"oidc-rate-secret",
    });
    expect(providerResponse.status).toBe(201);
    const provider=await providerResponse.json() as {id:string};
    const enabled=await api(`/api/v1/organizations/${organization.id}/oidc/providers/${provider.id}`,"PATCH",owner.token,{enabled:true});
    expect(enabled.status).toBe(200);

    const responses=await Promise.all(Array.from({length:25},()=>api(
      `/api/v1/organizations/oidc/start/${organization.id}/${provider.id}`,"GET",undefined,undefined,
      {"CF-Connecting-IP":"198.51.100.77"},
    )));
    expect(responses.filter(response=>response.status===302)).toHaveLength(20);
    expect(responses.filter(response=>response.status===429)).toHaveLength(5);
  },20_000);

  it("keeps OIDC providers isolated between organizations",async()=>{
    const owner=await createOwner();
    const createOrganization=async(name:string,slug:string)=>{
      const response=await api("/api/v1/organizations","POST",owner.token,{name,slug});
      expect(response.status).toBe(201);
      return await response.json() as {id:string};
    };
    const first=await createOrganization("OIDC tenant one",`oidc-one-${owner.id.toLowerCase()}`);
    const second=await createOrganization("OIDC tenant two",`oidc-two-${owner.id.toLowerCase()}`);
    vi.stubGlobal("fetch",vi.fn(async(input:RequestInfo|URL)=>{
      const url=String(input);
      if(url.endsWith("/.well-known/openid-configuration"))return new Response(JSON.stringify({
        issuer:"https://idp.example.com",
        authorization_endpoint:"https://idp.example.com/authorize",
        token_endpoint:"https://idp.example.com/token",
        jwks_uri:"https://idp.example.com/keys",
      }),{status:200});
      return new Response("not found",{status:404});
    }));

    const created=await api(`/api/v1/organizations/${first.id}/oidc/providers`,"POST",owner.token,{
      issuer:"https://idp.example.com",clientId:"tenant-one-client",clientSecret:"tenant-one-secret",
    });
    expect(created.status).toBe(201);
    const provider=await created.json() as {id:string};

    const otherList=await api(`/api/v1/organizations/${second.id}/oidc/providers`,"GET",owner.token);
    expect(otherList.status).toBe(200);
    expect(await otherList.json()).toMatchObject({items:[]});
    const otherEnable=await api(`/api/v1/organizations/${second.id}/oidc/providers/${provider.id}`,"PATCH",owner.token,{enabled:true});
    expect(otherEnable.status).toBe(404);
    const otherLink=await api(`/api/v1/organizations/${second.id}/oidc/${provider.id}/link`,"POST",owner.token,{});
    expect(otherLink.status).toBe(404);
    const otherLogin=await api(`/api/v1/organizations/oidc/start/${second.id}/${provider.id}`,"GET");
    expect(otherLogin.status).toBe(404);
  },20_000);

});
