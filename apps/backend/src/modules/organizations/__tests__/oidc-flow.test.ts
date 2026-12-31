import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createOidcAuthorization,
  exchangeAndVerifyOidcCode,
  type OidcProviderRecord,
} from "../services/oidc.service";

const encoder = new TextEncoder();
function b64(value: Uint8Array) {
  let binary = "";
  for (const byte of value) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");
}
function jsonPart(value: unknown) {
  return b64(encoder.encode(JSON.stringify(value)));
}
async function signedToken(privateKey: CryptoKey, claims: Record<string,unknown>) {
  const header = jsonPart({alg:"RS256",typ:"JWT",kid:"test-key"});
  const payload = jsonPart(claims);
  const input = `${header}.${payload}`;
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5",privateKey,encoder.encode(input));
  return `${input}.${b64(new Uint8Array(signature))}`;
}

const provider: OidcProviderRecord = {
  id:"01ARZ3NDEKTSV4RRFFQ69G5FAV",
  organization_id:"01ARZ3NDEKTSV4RRFFQ69G5FAW",
  issuer:"https://idp.example.com",
  client_id:"amal-client",
  redirect_uri:"https://api.example.com/api/v1/organizations/oidc/callback",
  scopes:"openid email profile",
  enabled:1,
  client_secret_ciphertext:"not-used-by-this-test",
};

const discovery = {
  issuer:provider.issuer,
  authorization_endpoint:"https://idp.example.com/authorize",
  token_endpoint:"https://idp.example.com/token",
  jwks_uri:"https://idp.example.com/keys",
};

describe("OIDC authorization code flow", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("creates a state, nonce and S256 PKCE authorization request", async () => {
    vi.stubGlobal("fetch",vi.fn(async () => new Response(JSON.stringify(discovery),{
      status:200,headers:{"Content-Type":"application/json"},
    })));
    const result = await createOidcAuthorization(provider);
    const url = new URL(result.authorizationUrl);
    expect(url.origin+url.pathname).toBe(discovery.authorization_endpoint);
    expect(url.searchParams.get("state")).toBe(result.state);
    expect(url.searchParams.get("nonce")).toBe(result.nonce);
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("code_challenge")).toBeTruthy();
    expect(url.searchParams.get("redirect_uri")).toBe(provider.redirect_uri);
  });

  it("rejects malformed discovery metadata instead of trusting provider JSON", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      issuer: provider.issuer,
      authorization_endpoint: "javascript:alert(1)",
      token_endpoint: 42,
      jwks_uri: null,
    }), { status: 200 })));
    await expect(createOidcAuthorization(provider)).rejects.toThrow(/discovery metadata is invalid/i);
  });

  it("validates issuer, audience, nonce, expiry and RS256 signature", async () => {
    const pair = await crypto.subtle.generateKey({
      name:"RSASSA-PKCS1-v1_5",modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:"SHA-256",
    },true,["sign","verify"]);
    const jwk = await crypto.subtle.exportKey("jwk",pair.publicKey) as JsonWebKey & {kid:string;use:string;alg:string};
    jwk.kid = "test-key"; jwk.use = "sig"; jwk.alg = "RS256";
    const nonce = "test-oidc-nonce";
    const idToken = await signedToken(pair.privateKey,{
      iss:provider.issuer,aud:provider.client_id,sub:"external-subject-123",
      exp:Math.floor(Date.now()/1000)+300,iat:Math.floor(Date.now()/1000),
      nonce,email:"member@example.invalid",email_verified:true,name:"Test Member",
    });
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/.well-known/openid-configuration")) {
        return new Response(JSON.stringify(discovery),{status:200});
      }
      if (url.endsWith("/token")) {
        return new Response(JSON.stringify({id_token:idToken}),{status:200});
      }
      if (url.endsWith("/keys")) {
        return new Response(JSON.stringify({keys:[jwk]}),{status:200});
      }
      return new Response("not found",{status:404});
    });
    vi.stubGlobal("fetch",fetchMock);
    const claims = await exchangeAndVerifyOidcCode({
      provider,code:"one-time-code",verifier:"pkce-verifier",nonce,clientSecret:"secret",
    });
    expect(claims).toEqual({
      issuer:provider.issuer,subject:"external-subject-123",
      email:"member@example.invalid",emailVerified:true,displayName:"Test Member",
    });
    const tokenRequest = fetchMock.mock.calls.find(call=>String(call[0]).endsWith("/token"));
    expect(tokenRequest).toBeTruthy();
  });

  it("rejects an ID token with a mismatched nonce", async () => {
    const pair = await crypto.subtle.generateKey({
      name:"RSASSA-PKCS1-v1_5",modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:"SHA-256",
    },true,["sign","verify"]);
    const jwk = await crypto.subtle.exportKey("jwk",pair.publicKey) as JsonWebKey & {kid:string;use:string};
    jwk.kid = "test-key"; jwk.use = "sig";
    const idToken = await signedToken(pair.privateKey,{
      iss:provider.issuer,aud:provider.client_id,sub:"external-subject-123",
      exp:Math.floor(Date.now()/1000)+300,iat:Math.floor(Date.now()/1000),nonce:"wrong",
    });
    vi.stubGlobal("fetch",vi.fn(async (input: RequestInfo | URL) => {
      const url=String(input);
      if(url.endsWith("/.well-known/openid-configuration")) return new Response(JSON.stringify(discovery),{status:200});
      if(url.endsWith("/token")) return new Response(JSON.stringify({id_token:idToken}),{status:200});
      if(url.endsWith("/keys")) return new Response(JSON.stringify({keys:[jwk]}),{status:200});
      return new Response("not found",{status:404});
    }));
    await expect(exchangeAndVerifyOidcCode({
      provider,code:"one-time-code",verifier:"pkce-verifier",nonce:"expected",clientSecret:"secret",
    })).rejects.toThrow(/validation failed/i);
  });

  it("rejects a mismatched authorized-party claim even with a single audience", async () => {
    const pair = await crypto.subtle.generateKey({
      name:"RSASSA-PKCS1-v1_5",modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:"SHA-256",
    },true,["sign","verify"]);
    const jwk = await crypto.subtle.exportKey("jwk",pair.publicKey) as JsonWebKey & {kid:string;use:string;alg:string};
    jwk.kid = "test-key"; jwk.use = "sig"; jwk.alg = "RS256";
    const nonce = "expected-oidc-nonce";
    const idToken = await signedToken(pair.privateKey,{
      iss:provider.issuer,aud:provider.client_id,azp:"different-client",sub:"external-subject-123",
      exp:Math.floor(Date.now()/1000)+300,iat:Math.floor(Date.now()/1000),nonce,
    });
    vi.stubGlobal("fetch",vi.fn(async (input: RequestInfo | URL) => {
      const url=String(input);
      if(url.endsWith("/.well-known/openid-configuration")) return new Response(JSON.stringify(discovery),{status:200});
      if(url.endsWith("/token")) return new Response(JSON.stringify({id_token:idToken}),{status:200});
      if(url.endsWith("/keys")) return new Response(JSON.stringify({keys:[jwk]}),{status:200});
      return new Response("not found",{status:404});
    }));
    await expect(exchangeAndVerifyOidcCode({
      provider,code:"one-time-code",verifier:"pkce-verifier",nonce,clientSecret:"secret",
    })).rejects.toThrow(/validation failed/i);
  });
});
