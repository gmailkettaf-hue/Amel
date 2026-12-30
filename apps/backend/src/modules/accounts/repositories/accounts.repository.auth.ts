import { ulid } from "ulid";
import { publishOutboxIfChanged } from "@amal/events";
import type { VerificationRow } from "./accounts.repository.types";
import { retrySqliteBusy } from "./accounts.repository.types";
import { AccountsRepositoryCore } from "./accounts.repository.core";

export class AccountsAuthRepository extends AccountsRepositoryCore {
  async createVerification(input: {
    id: string;
    userId: string;
    phone: string;
    tokenHash: string;
    expiresAt: number;
    now: number;
  }): Promise<void> {
    await retrySqliteBusy(() => this.db.batch([
      this.db.prepare(
        "UPDATE verification_tokens SET consumed_at = ? WHERE user_id = ? AND consumed_at IS NULL",
      ).bind(input.now, input.userId),
      this.db.prepare(
        "INSERT INTO verification_tokens (id, user_id, phone, token_hash, purpose, attempts, expires_at, created_at) VALUES (?, ?, ?, ?, 'phone_verification', 0, ?, ?)",
      ).bind(input.id, input.userId, input.phone, input.tokenHash, input.expiresAt, input.now),
    ]));
  }

  getVerification(id: string): Promise<VerificationRow | null> {
    return this.db.prepare(
      "SELECT id, user_id, phone, token_hash, attempts, expires_at, consumed_at, locked_until FROM verification_tokens WHERE id = ? LIMIT 1",
    ).bind(id).first<VerificationRow>();
  }

  async incrementVerificationAttempts(id: string, now: number): Promise<void> {
    await retrySqliteBusy(() => this.db.prepare(
      "UPDATE verification_tokens SET attempts = attempts + 1, locked_until = CASE WHEN attempts + 1 >= 5 THEN ? ELSE locked_until END WHERE id = ? AND consumed_at IS NULL",
    ).bind(now + 60 * 60 * 1000, id).run());
  }

  async recordRateLimitedAttempt(input: {
    phone: string;
    ip: string;
    action: "otp_request" | "otp_verify";
    dimension: "phone" | "ip";
    limit: number;
    windowMs: number;
    now: number;
  }): Promise<string | null> {
    const id = ulid();
    const column = input.dimension === "phone" ? "phone" : "ip";
    const value = input.dimension === "phone" ? input.phone : input.ip;
    const result = await retrySqliteBusy(() => this.db.prepare(
      `INSERT INTO login_attempts (id, phone, ip, action, success, attempted_at)
       SELECT ?, ?, ?, ?, 0, ?
       WHERE (SELECT COUNT(*) FROM login_attempts WHERE ${column} = ? AND action = ? AND attempted_at >= ?) < ?`,
    ).bind(
      id, input.phone, input.ip, input.action, input.now,
      value, input.action, input.now - input.windowMs, input.limit,
    ).run());
    return result.meta.changes === 1 ? id : null;
  }

  async ensureOwnerRoleByVerifiedEmail(userId: string, email: string): Promise<boolean> {
    const normalizedEmail = email.trim().toLowerCase();
    const now = Date.now();
    const results = await retrySqliteBusy(() => this.db.batch([
      this.db.prepare(`
        INSERT INTO owner_bootstrap_lock (singleton, owner_user_id, created_at)
        SELECT 1, id, ?
        FROM users
        WHERE id = ? AND email = ? AND status = 'active'
          AND NOT EXISTS (SELECT 1 FROM owner_bootstrap_lock WHERE singleton = 1)
        LIMIT 1
      `).bind(now, userId, normalizedEmail),
      this.db.prepare(`
        INSERT INTO user_roles (user_id, role, assigned_at)
        SELECT owner_user_id, 'super_admin', ?
        FROM owner_bootstrap_lock
        WHERE singleton = 1 AND owner_user_id = ?
          AND NOT EXISTS (
            SELECT 1 FROM user_roles
            WHERE user_id = owner_bootstrap_lock.owner_user_id AND role = 'super_admin'
          )
      `).bind(now, userId),
      this.db.prepare(`
        INSERT INTO owner_bootstrap_audit (id, owner_user_id, action, created_at)
        SELECT 'owner-bootstrap-social-v1', owner_user_id, 'owner_promoted', ?
        FROM owner_bootstrap_lock
        WHERE singleton = 1 AND owner_user_id = ?
          AND EXISTS (SELECT 1 FROM user_roles WHERE user_id = ? AND role = 'super_admin')
          AND NOT EXISTS (SELECT 1 FROM owner_bootstrap_audit WHERE id = 'owner-bootstrap-social-v1')
      `).bind(now, userId, userId),
    ]));
    return results[0].meta.changes === 1 && results[1].meta.changes === 1 &&
      results[2].meta.changes === 1;
  }

  async updatePasswordHash(userId: string, passwordHash: string, now: number): Promise<void> {
    await retrySqliteBusy(() => this.db.prepare(
      "UPDATE user_credentials SET password_hash = ?, password_updated_at = ?, updated_at = ? WHERE user_id = ?",
    ).bind(passwordHash, now, now, userId).run());
  }

  async recordLoginAttempt(input: {
    phone: string;
    ip: string;
    ipLimit: number;
    ipWindowMs: number;
    accountFailureLimit: number;
    accountWindowMs: number;
    now: number;
  }): Promise<string | null> {
    const id = ulid();
    // Reserve the attempt atomically against both ceilings. Pending attempts count
    // provisionally as failures until successful authentication marks them successful;
    // this closes the cross-IP race in a separate count-then-insert sequence.
    const result = await retrySqliteBusy(() => this.db.prepare(
      `INSERT INTO login_attempts (id, phone, ip, action, success, attempted_at)
       SELECT ?, ?, ?, 'login', 0, ?
       WHERE (SELECT COUNT(*) FROM login_attempts
              WHERE ip = ? AND action = 'login' AND attempted_at >= ?) < ?
         AND (SELECT COUNT(*) FROM login_attempts
              WHERE phone = ? AND action = 'login' AND success = 0 AND attempted_at >= ?) < ?`,
    ).bind(
      id, input.phone, input.ip, input.now,
      input.ip, input.now - input.ipWindowMs, input.ipLimit,
      input.phone, input.now - input.accountWindowMs, input.accountFailureLimit,
    ).run());
    return result.meta.changes === 1 ? id : null;
  }

  async markAttemptSuccessful(id: string): Promise<void> {
    await retrySqliteBusy(() => this.db.prepare("UPDATE login_attempts SET success = 1 WHERE id = ?").bind(id).run());
  }
}
