import { describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { ulid } from "ulid";
import type { Env } from "../../../types";
import { app } from "../../../index";
import { signAccessToken } from "../../accounts/services/crypto";

const workerEnv: Env = {
  DB: env.DB,
  APP_ENV: "test",
  JWT_SECRET: "organization-route-test-secret-32-characters",
  AUTH_PEPPER: "organization-route-test-pepper-32-characters",
  CORS_ALLOWED_ORIGINS: "https://amal-core.pages.dev",
};

async function createActor(displayName: string) {
  const id = ulid(), now = Date.now();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO users(id,phone,email,display_name,status,created_at,updated_at) VALUES(?,NULL,?,?, 'active',?,?)")
      .bind(id, `${id}@example.invalid`, displayName, now, now),
    env.DB.prepare("INSERT INTO user_roles(user_id,role,assigned_at) VALUES(?,'customer',?)").bind(id,now),
  ]);
  const token = await signAccessToken(id,["customer"],workerEnv.JWT_SECRET,now);
  return { id, token:token.token };
}

function request(path: string, method: string, token: string, body?: unknown) {
  return app.request(path, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type":"application/json",
      "CF-Connecting-IP":"198.51.100.40",
    },
    ...(body === undefined ? {} : { body:JSON.stringify(body) }),
  }, workerEnv);
}

describe("Organization tenancy routes", () => {
  it("enforces membership isolation and audits member administration and ownership transfer", async () => {
    const owner = await createActor("Org owner");
    const member = await createActor("Org member");
    const outsider = await createActor("Unrelated user");

    const created = await request("/api/v1/organizations","POST",owner.token,{
      name:"Isolation test organization",
      slug:`org-${owner.id.toLowerCase()}`,
    });
    expect(created.status).toBe(201);
    const organization = await created.json() as {id:string;role:string};
    expect(organization.role).toBe("owner");

    const added = await request(`/api/v1/organizations/${organization.id}/members`,"POST",owner.token,{
      email:`${member.id}@example.invalid`, role:"member",
    });
    expect(added.status).toBe(201);

    const outsiderContext = await request(`/api/v1/organizations/${organization.id}/context`,"GET",outsider.token);
    expect(outsiderContext.status).toBe(404);

    const update = await request(`/api/v1/organizations/${organization.id}/members/${member.id}`,"PATCH",owner.token,{
      role:"manager",
    });
    expect(update.status).toBe(200);
    const transfer = await request(`/api/v1/organizations/${organization.id}/transfer-ownership`,"POST",owner.token,{
      targetUserId:member.id,
    });
    expect(transfer.status).toBe(200);

    const oldOwnerContext = await request(`/api/v1/organizations/${organization.id}/context`,"GET",owner.token);
    const newOwnerContext = await request(`/api/v1/organizations/${organization.id}/context`,"GET",member.token);
    expect(oldOwnerContext.status).toBe(200);
    expect(newOwnerContext.status).toBe(200);
    expect((await newOwnerContext.json() as {role:string}).role).toBe("owner");

    const verified = await request(`/api/v1/organizations/${organization.id}/audit/verify`,"GET",member.token);
    expect(verified.status).toBe(200);
    expect(await verified.json()).toMatchObject({valid:true,checked:4,reason:null});
  }, 20_000);

  it("does not let a regular member assign organization administrator privileges", async () => {
    const owner = await createActor("Permission owner");
    const member = await createActor("Permission member");
    const target = await createActor("Permission target");
    const created = await request("/api/v1/organizations","POST",owner.token,{
      name:"Role boundary organization", slug:`role-${owner.id.toLowerCase()}`,
    });
    const organization = await created.json() as {id:string};
    await request(`/api/v1/organizations/${organization.id}/members`,"POST",owner.token,{
      email:`${member.id}@example.invalid`,role:"member",
    });
    const response = await request(`/api/v1/organizations/${organization.id}/members`,"POST",member.token,{
      email:`${target.id}@example.invalid`,role:"admin",
    });
    expect(response.status).toBe(403);
  }, 20_000);
});
