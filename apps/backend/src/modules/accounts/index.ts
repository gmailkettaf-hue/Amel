import { BadRequestError, ConflictError, NotFoundError } from "@amal/errors";
import { AccountsRepository } from "./repositories/accounts.repository";

export { accountsAuth } from "./auth.guard";
export { registerAccountsRoutes } from "./accounts.routes";
export { AccountsService } from "./services/accounts.service";
export { createOpaqueToken, hashOpaqueToken, hashPassword, signAccessToken } from "./services/crypto";

export async function createAdminManagedArtisan(db: D1Database, input: { id: string; displayName: string; commune: string; addressText: string | null; bio: string | null; yearsExperience: number; email?: string | null; passwordHash?: string | null; now: number }): Promise<void> {
  return new AccountsRepository(db).createAdminManagedArtisan(input);
}

export async function getAccountById(db: D1Database, userId: string) {
  return new AccountsRepository(db).getAccount(userId);
}

export async function getAccountMetrics(db: D1Database) {
  return new AccountsRepository(db).getAdminMetrics();
}

export async function listAccountsForAdmin(db: D1Database) {
  return new AccountsRepository(db).listAccountsForAdmin();
}

export function prepareAdminRoleChange(
  db: D1Database,
  input: { userId: string; roles: readonly ("customer" | "artisan" | "admin")[]; adminId: string; now: number },
) {
  return new AccountsRepository(db).prepareAdminRoleChange(input.userId,input.roles,input.adminId,input.now);
}

export function prepareAdminStatusChange(
  db: D1Database,
  input: { userId: string; expectedStatus: "active" | "suspended"; nextStatus: "active" | "suspended"; adminId: string; now: number },
) {
  return new AccountsRepository(db).prepareAdminStatusChange(input.userId,input.expectedStatus,input.nextStatus,input.adminId,input.now);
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
  if (blockerUserId === blockedUserId) {
    throw new BadRequestError("You cannot block your own account");
  }
  const repository = new AccountsRepository(db);
  const [blocker, blocked] = await Promise.all([
    repository.getUserById(blockerUserId),
    repository.getUserById(blockedUserId),
  ]);
  if (!blocker || !blocked) throw new NotFoundError("Account not found");
  try {
    await repository.blockUser(blockerUserId, blockedUserId, reason);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/UNIQUE constraint failed: user_blocks/i.test(message)) {
      throw new ConflictError("This account is already blocked");
    }
    throw error;
  }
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

export async function findActiveAccountByEmail(db: D1Database, email: string) {
  return new AccountsRepository(db).findActiveUserByEmail(email);
}

export async function listAccountSummaries(db: D1Database, userIds: string[]) {
  return new AccountsRepository(db).listAccountSummaries(userIds);
}

export async function createAuthHandoffCode(
  db: D1Database,
  input: { id:string; userId:string; codeHash:string; targetOrigin:string; expiresAt:number; createdAt:number },
) {
  return new AccountsRepository(db).createAuthHandoffCode(input);
}

export function prepareAuthHandoffCode(
  db: D1Database,
  input: { id:string; userId:string; codeHash:string; targetOrigin:string; expiresAt:number; createdAt:number },
) {
  return new AccountsRepository(db).prepareAuthHandoffCode(input);
}
