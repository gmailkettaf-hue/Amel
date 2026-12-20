import type { D1Database } from "@cloudflare/workers-types";
import { AccountsRepository } from "./repositories/accounts.repository";

export { accountsAuth } from "./auth.guard";
export { registerAccountsRoutes } from "./accounts.routes";
export { AccountsService } from "./services/accounts.service";

export async function getAccountById(db: D1Database, userId: string) {
  return new AccountsRepository(db).getAccount(userId);
}

export async function hasUserBlock(
  db: D1Database,
  blockerUserId: string,
  blockedUserId: string,
): Promise<boolean> {
  return new AccountsRepository(db).hasUserBlock(blockerUserId, blockedUserId);
}

export async function blockUser(
  db: D1Database,
  blockerUserId: string,
  blockedUserId: string,
  reason?: string,
): Promise<void> {
  return new AccountsRepository(db).blockUser(blockerUserId, blockedUserId, reason);
}

export async function unblockUser(
  db: D1Database,
  blockerUserId: string,
  blockedUserId: string,
): Promise<boolean> {
  return new AccountsRepository(db).unblockUser(blockerUserId, blockedUserId);
}

export async function runAccountsMaintenance(db: D1Database, now?: number): Promise<void> {
  return new AccountsRepository(db).runMaintenance(now);
}
