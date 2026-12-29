import { runOrganizationMutationWithAudit } from "./organization-audit.service";

export async function createOrganizationWithOwner(
  db: D1Database,
  input: { id: string; name: string; slug: string; actorUserId: string; now: number; requestId: string | null },
) {
  await runOrganizationMutationWithAudit(db, () => [
    db.prepare("INSERT INTO organizations(id,slug,name,status,created_by,created_at,updated_at) VALUES(?,?,?,'active',?,?,?)")
      .bind(input.id,input.slug,input.name,input.actorUserId,input.now,input.now),
    db.prepare("INSERT INTO organization_memberships(organization_id,user_id,role,status,invited_by,created_at,updated_at) VALUES(?,?,'owner','active',?,?,?)")
      .bind(input.id,input.actorUserId,input.actorUserId,input.now,input.now),
  ], {
    organizationId:input.id, actorUserId:input.actorUserId, action:"organization.created",
    targetType:"organization", targetId:input.id, requestId:input.requestId,
    occurredAt:input.now, payload:{ name:input.name, slug:input.slug },
  }, { initialHead:{ sequence:0, last_hash:"GENESIS" } });
  return { id:input.id, name:input.name, slug:input.slug, role:"owner" as const };
}

export async function transferOrganizationOwnership(
  db: D1Database,
  input: { organizationId: string; previousOwnerId: string; newOwnerId: string; previousTargetRole: string; requestId: string | null },
) {
  const now = Date.now();
  await runOrganizationMutationWithAudit(db, () => [
    db.prepare("UPDATE organization_memberships SET role='admin',updated_at=? WHERE organization_id=? AND user_id=? AND role='owner'")
      .bind(now,input.organizationId,input.previousOwnerId),
    db.prepare("UPDATE organization_memberships SET role='owner',updated_at=? WHERE organization_id=? AND user_id=? AND status='active'")
      .bind(now,input.organizationId,input.newOwnerId),
  ], {
    organizationId:input.organizationId, actorUserId:input.previousOwnerId,
    action:"organization.owner.transferred", targetType:"membership", targetId:input.newOwnerId,
    requestId:input.requestId,
    occurredAt:now, payload:{ previousOwnerId:input.previousOwnerId, newOwnerId:input.newOwnerId },
  });
}
