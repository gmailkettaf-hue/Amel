import type { Context } from "hono";
import { ForbiddenError, NotFoundError } from "@amal/errors";
import { requireUlidParam } from "../../http";
import type { AppEnv } from "../../types";
import { getAccountById } from "../accounts";

export function idParam(c: Context<AppEnv>, key = "id"): string {
  return requireUlidParam(c, key);
}
export async function activeUser(c: Context<AppEnv>) {
  const account = await getAccountById(c.env.DB, c.get("auth").userId);
  if (!account || account.user.status !== "active") throw new ForbiddenError("Active account required");
  return account;
}
export async function ownedCampaign(c: Context<AppEnv>, id: string) {
  const row = await c.env.DB.prepare("SELECT * FROM advertising_campaigns WHERE id=?").bind(id).first<Record<string, unknown>>();
  if (!row) throw new NotFoundError("Campaign not found");
  if (row.owner_id !== c.get("auth").userId) throw new ForbiddenError("Campaign owner required");
  return row;
}
