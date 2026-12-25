import { ulid } from "ulid";

export type SupportStatus = "open" | "pending_customer" | "pending_support" | "resolved" | "closed";
export class SupportRepository {
  constructor(private readonly db: D1Database) {}

  async create(ownerId: string, subject: string, body: string) {
    const id = ulid(), messageId = ulid(), now = Date.now();
    await this.db.batch([
      this.db.prepare("INSERT INTO support_cases(id,owner_id,subject,status,created_at,updated_at) VALUES(?,?,?,'pending_support',?,?)")
        .bind(id, ownerId, subject, now, now),
      this.db.prepare("INSERT INTO support_case_messages(id,case_id,sender_id,body,created_at) VALUES(?,?,?,?,?)")
        .bind(messageId, id, ownerId, body, now),
    ]);
    return { id, messageId, status: "pending_support" as const };
  }

  async list(ownerId?: string) {
    const query = ownerId
      ? this.db.prepare("SELECT c.*, (SELECT body FROM support_case_messages m WHERE m.case_id=c.id ORDER BY m.created_at DESC LIMIT 1) AS latest_message FROM support_cases c WHERE c.owner_id=? ORDER BY c.updated_at DESC LIMIT 100").bind(ownerId)
      : this.db.prepare("SELECT c.*, (SELECT body FROM support_case_messages m WHERE m.case_id=c.id ORDER BY m.created_at DESC LIMIT 1) AS latest_message FROM support_cases c ORDER BY c.updated_at DESC LIMIT 200");
    const result = await query.all();
    return result.results;
  }

  async getOwnedCase(id: string, ownerId: string) {
    return this.db.prepare("SELECT id,owner_id,subject,status,created_at,updated_at,closed_at FROM support_cases WHERE id=? AND owner_id=?")
      .bind(id, ownerId).first<{ id: string; owner_id: string; subject: string; status: SupportStatus; created_at: number; updated_at: number; closed_at: number | null }>();
  }

  async getCase(id: string) {
    return this.db.prepare("SELECT id,status FROM support_cases WHERE id=?")
      .bind(id).first<{ id: string; status: SupportStatus }>();
  }

  async history(id: string) {
    const result = await this.db.prepare("SELECT id,case_id,sender_id,body,created_at FROM support_case_messages WHERE case_id=? ORDER BY created_at ASC LIMIT 500")
      .bind(id).all();
    return result.results;
  }

  async reply(id: string, senderId: string, body: string, senderIsAdmin: boolean) {
    const current = await this.db.prepare("SELECT status FROM support_cases WHERE id=?")
      .bind(id).first<{ status: SupportStatus }>();
    if (!current || current.status === "resolved" || current.status === "closed") return null;
    const messageId = ulid(), now = Date.now();
    const nextStatus = senderIsAdmin ? "pending_customer" : "pending_support";
    const results = await this.db.batch([
      this.db.prepare("INSERT INTO support_case_messages(id,case_id,sender_id,body,created_at) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM support_cases WHERE id=? AND status=?)")
        .bind(messageId, id, senderId, body, now, id, current.status),
      this.db.prepare("UPDATE support_cases SET status=?,updated_at=? WHERE id=? AND status=? AND changes()=1")
        .bind(nextStatus, now, id, current.status),
      this.db.prepare("INSERT INTO support_case_status_history(id,case_id,actor_id,from_status,to_status,created_at) SELECT ?,?,?,?,?,? WHERE changes()=1 AND ?<>?")
        .bind(ulid(), id, senderId, current.status, nextStatus, now, nextStatus, current.status),
    ]);
    return results[0].meta.changes === 1 ? { id: messageId, status: nextStatus } : null;
  }

  async setStatus(id: string, status: SupportStatus, actorId: string) {
    const current = await this.db.prepare("SELECT status FROM support_cases WHERE id=?")
      .bind(id).first<{ status: SupportStatus }>();
    if (!current) return { exists: false, changed: false };
    if (current.status === status) return { exists: true, changed: false };
    const now = Date.now();
    const results = await this.db.batch([
      this.db.prepare("UPDATE support_cases SET status=?,updated_at=?,closed_at=CASE WHEN ?='closed' THEN ? WHEN ? IN ('open','pending_customer','pending_support') THEN NULL ELSE closed_at END WHERE id=? AND status=?")
        .bind(status, now, status, now, status, id, current.status),
      this.db.prepare("INSERT INTO support_case_status_history(id,case_id,actor_id,from_status,to_status,created_at) SELECT ?,?,?,?,?,? WHERE changes()=1")
        .bind(ulid(), id, actorId, current.status, status, now),
    ]);
    return { exists: true, changed: results[0].meta.changes === 1 };
  }

  async statusHistory(id: string) {
    const result = await this.db.prepare("SELECT id,case_id,actor_id,from_status,to_status,created_at FROM support_case_status_history WHERE case_id=? ORDER BY created_at ASC LIMIT 200")
      .bind(id).all();
    return result.results;
  }
}
