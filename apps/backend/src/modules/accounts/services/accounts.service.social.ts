import { BadRequestError, ConflictError, NotFoundError } from "@amal/errors";
import type { RequestMeta } from "./accounts.service.types";
import { accountView } from "./accounts.service.types";
import { AccountsServiceAuth } from "./accounts.service.auth";

export class AccountsServiceSocial extends AccountsServiceAuth {
  async blockUser(blockerUserId: string, blockedUserId: string, reason?: string): Promise<void> {
    if (blockerUserId === blockedUserId) throw new BadRequestError("You cannot block your own account");
    const [blocker, blocked] = await Promise.all([
      this.repository.getUserById(blockerUserId),
      this.repository.getUserById(blockedUserId),
    ]);
    if (!blocker || !blocked) throw new NotFoundError("Account not found");
    try {
      await this.repository.blockUser(blockerUserId, blockedUserId, reason);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/UNIQUE constraint failed: user_blocks/i.test(message)) {
        throw new ConflictError("This account is already blocked");
      }
      throw error;
    }
  }

  unblockUser(blockerUserId: string, blockedUserId: string): Promise<boolean> {
    return this.repository.unblockUser(blockerUserId, blockedUserId);
  }

  hasUserBlock(blockerUserId: string, blockedUserId: string): Promise<boolean> {
    return this.repository.hasUserBlock(blockerUserId, blockedUserId);
  }

  runMaintenance(now?: number): Promise<void> {
    return this.repository.runMaintenance(now);
  }
}
