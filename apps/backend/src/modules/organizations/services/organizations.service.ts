import { ConflictError } from "@amal/errors";
import { ulid } from "ulid";
import { appendOrganizationAuditEvent } from "./organization-audit.service";

export async function createOrganizationWithOwner(
  db: D1Database,
  input: { id: string; name: string; slug: string; actorUserId: string; now: number; requestId: string | null },
) {
  await db.batch([
    db.prepare("INSERT INTO organizations(id,slug,name,status,created_by,created_at,updated_at) VALUES(?,?,?,'active',?,?,?)")
      .bind(input.id,input.slug,input.name,input.actorUserId,input.now,input.now),
    db.prepare("INSERT INTO organization_memberships(organization_id,user_id,role,status,invited_by,created_at,updated_at) VALUES(?,?,'owner','active',?,?,?)")
      .bind(input.id,input.actorUserId,input.actorUserId,input.now,input.now),
  ]);
  try {
    await appendOrganizationAuditEvent(db, {
      organizationId:input.id, actorUserId:input.actorUserId, action:"organization.created",
      targetType:"organization", targetId:input.id, requestId:input.requestId,
      payload:{ name:input.name, slug:input.slug },
    });
  } catch (error) {
    await db.prepare("DELETE FROM organizations WHERE id=?").bind(input.id).run();
    throw error;
  }
  return { id:input.id, name:input.name, slug:input.slug, role:"owner" as const };
}
