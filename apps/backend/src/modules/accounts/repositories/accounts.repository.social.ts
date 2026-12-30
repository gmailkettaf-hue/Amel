import { ulid } from "ulid";
import { publishOutboxIfChanged } from "@amal/events";
import { retrySqliteBusy } from "./accounts.repository.types";
import { AccountsAdminRepository } from "./accounts.repository.admin";

export class AccountsSocialRepository extends AccountsAdminRepository {
  async hasUserBlock(blockerUserId: string, blockedUserId: string): Promise<boolean> {
    const result = await this.db.prepare(
      "SELECT 1 AS found FROM user_blocks WHERE blocker_user_id = ? AND blocked_user_id = ? LIMIT 1",
    ).bind(blockerUserId, blockedUserId).first<{ found: number }>();
    return result !== null;
  }

  async blockUser(blockerUserId: string, blockedUserId: string, reason?: string): Promise<void> {
    const now = Date.now();
    await retrySqliteBusy(() => this.db.batch([
      this.db.prepare(
        "INSERT INTO user_blocks (id, blocker_user_id, blocked_user_id, reason, created_at) VALUES (?, ?, ?, ?, ?)",
      ).bind(ulid(), blockerUserId, blockedUserId, reason ?? null, now),
      ...publishOutboxIfChanged(this.db, {
        id: ulid(),
        aggregateId: blockerUserId,
        aggregateType: "User",
        eventType: "Accounts.UserBlocked",
        schemaVersion: 1,
        partitionKey: blockerUserId,
        payload: { blockerUserId, blockedUserId },
        createdAt: now,
      }),
    ]));
  }

  async unblockUser(blockerUserId: string, blockedUserId: string): Promise<boolean> {
    const now = Date.now();
    const results = await retrySqliteBusy(() => this.db.batch([
      this.db.prepare(
        "DELETE FROM user_blocks WHERE blocker_user_id = ? AND blocked_user_id = ?",
      ).bind(blockerUserId, blockedUserId),
      ...publishOutboxIfChanged(this.db, {
        id: ulid(),
        aggregateId: blockerUserId,
        aggregateType: "User",
        eventType: "Accounts.UserUnblocked",
        schemaVersion: 1,
        partitionKey: blockerUserId,
        payload: { blockerUserId, blockedUserId },
        createdAt: now,
      }),
    ]));
    return results[0].meta.changes === 1;
  }

  async runMaintenance(now = Date.now()): Promise<void> {
    await retrySqliteBusy(() => this.db.batch([
      this.db.prepare(`DELETE FROM verification_tokens WHERE id IN (
        SELECT id FROM verification_tokens WHERE expires_at < ? OR consumed_at < ?
        ORDER BY created_at LIMIT 500
      )`).bind(now - 7 * 24 * 60 * 60 * 1000, now - 7 * 24 * 60 * 60 * 1000),
      this.db.prepare(`DELETE FROM sessions WHERE id IN (
        SELECT id FROM sessions WHERE expires_at < ? OR revoked_at < ?
        ORDER BY expires_at LIMIT 500
      )`).bind(now, now - 30 * 24 * 60 * 60 * 1000),
      this.db.prepare(`DELETE FROM login_attempts WHERE id IN (
        SELECT id FROM login_attempts WHERE attempted_at < ?
        ORDER BY attempted_at LIMIT 500
      )`).bind(now - 30 * 24 * 60 * 60 * 1000),
    ]));
  }
}
