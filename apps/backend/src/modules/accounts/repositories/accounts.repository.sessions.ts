import { ulid } from "ulid";
import { publishOutboxIfChanged } from "@amal/events";
import { retrySqliteBusy } from "./accounts.repository.types";
import { AccountsAuthRepository } from "./accounts.repository.auth";
import type { SessionInput, SessionRow } from "./accounts.repository.types";

export class AccountsSessionRepository extends AccountsAuthRepository {
  async verifyAndCreateSession(input: {
    userId: string;
    verificationId: string;
    session: SessionInput;
    now: number;
  }): Promise<boolean> {
    const statements = [
      this.db.prepare(
        "UPDATE verification_tokens SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL AND expires_at > ? AND (locked_until IS NULL OR locked_until <= ?)",
      ).bind(input.now, input.verificationId, input.now, input.now),
      this.db.prepare(
        "UPDATE users SET status = 'active', phone_verified_at = ?, updated_at = ? WHERE id = ? AND status = 'pending_verification' AND changes() = 1",
      ).bind(input.now, input.now, input.userId),
      this.sessionInsertIfChanged(input.session),
      ...publishOutboxIfChanged(this.db, {
        id: ulid(),
        aggregateId: input.userId,
        aggregateType: "User",
        eventType: "Accounts.UserVerified",
        schemaVersion: 1,
        partitionKey: input.userId,
        payload: { userId: input.userId },
        createdAt: input.now,
      }),
    ];
    const results = await retrySqliteBusy(() => this.db.batch(statements));
    return results[2].meta.changes === 1;
  }

  async createSession(session: SessionInput): Promise<void> {
    await retrySqliteBusy(() => this.db.batch([this.sessionInsert(session)]));
  }

  private sessionInsert(session: SessionInput): D1PreparedStatement {
    return this.db.prepare(
      "INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at, created_at, last_used_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    ).bind(
      session.id, session.userId, session.refreshTokenHash, session.expiresAt,
      session.createdAt, session.createdAt, session.ip, session.userAgent,
    );
  }

  private sessionInsertIfChanged(session: SessionInput): D1PreparedStatement {
    return this.db.prepare(
      "INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at, created_at, last_used_at, ip, user_agent) SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE changes() = 1",
    ).bind(
      session.id, session.userId, session.refreshTokenHash, session.expiresAt,
      session.createdAt, session.createdAt, session.ip, session.userAgent,
    );
  }

  getSessionByHash(hash: string, now: number): Promise<SessionRow | null> {
    return this.db.prepare(
      "SELECT id, user_id, refresh_token_hash, expires_at, revoked_at FROM sessions WHERE refresh_token_hash = ? AND expires_at > ? AND revoked_at IS NULL LIMIT 1",
    ).bind(hash, now).first<SessionRow>();
  }

  async rotateSession(oldSession: SessionRow, nextSession: SessionInput): Promise<boolean> {
    const results = await retrySqliteBusy(() => this.db.batch([
      this.db.prepare("DELETE FROM sessions WHERE id = ? AND refresh_token_hash = ?")
        .bind(oldSession.id, oldSession.refresh_token_hash),
      this.db.prepare(
        "INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at, created_at, last_used_at, ip, user_agent) SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE changes() = 1",
      ).bind(
        nextSession.id, nextSession.userId, nextSession.refreshTokenHash, nextSession.expiresAt,
        nextSession.createdAt, nextSession.createdAt, nextSession.ip, nextSession.userAgent,
      ),
    ]));
    return results[1].meta.changes === 1;
  }

  async deleteSessionByHash(hash: string): Promise<void> {
    await retrySqliteBusy(() => this.db.prepare("DELETE FROM sessions WHERE refresh_token_hash = ?").bind(hash).run());
  }

  prepareAuthHandoffCode(input: {
    id:string; userId:string; codeHash:string; targetOrigin:string; expiresAt:number; createdAt:number;
  }): D1PreparedStatement {
    return this.db.prepare(
      "INSERT INTO auth_handoff_codes (id,user_id,code_hash,target_origin,expires_at,created_at) VALUES (?,?,?,?,?,?)",
    ).bind(input.id,input.userId,input.codeHash,input.targetOrigin,input.expiresAt,input.createdAt);
  }

  async createAuthHandoffCode(input: {
    id:string; userId:string; codeHash:string; targetOrigin:string; expiresAt:number; createdAt:number;
  }): Promise<void> {
    await this.prepareAuthHandoffCode(input).run();
  }
}
