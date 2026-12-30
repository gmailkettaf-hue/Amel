import { ulid } from "ulid";
import { publishOutboxIfChanged } from "@amal/events";
import { AccountsSessionRepository } from "./accounts.repository.sessions";

export class AccountsAdminRepository extends AccountsSessionRepository {
  async listAccountsForAdmin() {
    const result = await this.db.prepare(`
      SELECT u.id,u.phone,u.email,u.display_name,u.status,u.phone_verified_at,u.created_at,
        COALESCE(GROUP_CONCAT(ur.role, ','), '') AS roles
      FROM users u LEFT JOIN user_roles ur ON ur.user_id=u.id
      GROUP BY u.id ORDER BY u.created_at DESC LIMIT 100
    `).all<{
      id:string; phone:string|null; email:string|null; display_name:string; status:string;
      phone_verified_at:number|null; created_at:number; roles:string;
    }>();
    return result.results;
  }

  async getAdminMetrics() {
    return this.db.prepare(`
      SELECT COUNT(*) AS total,
        COALESCE(SUM(CASE WHEN status='active' THEN 1 ELSE 0 END),0) AS active,
        COALESCE(SUM(CASE WHEN status='suspended' THEN 1 ELSE 0 END),0) AS suspended
      FROM users
    `).first<{total:number;active:number;suspended:number}>();
  }

  prepareAdminRoleChange(
    userId: string,
    roles: readonly ("customer" | "artisan" | "admin")[],
    adminId: string,
    now: number,
  ): D1PreparedStatement[] {
    const statements: D1PreparedStatement[] = [
      this.db.prepare(`UPDATE users SET updated_at=?
        WHERE id=? AND status='active'
          AND NOT EXISTS (SELECT 1 FROM user_roles WHERE user_id=? AND role='super_admin')`)
        .bind(now,userId,userId),
      this.db.prepare("DELETE FROM user_roles WHERE user_id=? AND changes()=1").bind(userId),
    ];
    for (const role of roles) {
      statements.push(this.db.prepare(`INSERT INTO user_roles(user_id,role,assigned_at)
        SELECT ?,?,? WHERE EXISTS (
          SELECT 1 FROM users
          WHERE id=? AND status='active'
            AND NOT EXISTS (SELECT 1 FROM user_roles WHERE user_id=? AND role='super_admin')
        )`).bind(userId,role,now,userId,userId));
    }
    statements.push(...publishOutboxIfChanged(this.db,{
      id:ulid(),aggregateId:userId,aggregateType:"User",eventType:"Accounts.UserRolesChanged",
      schemaVersion:1,partitionKey:userId,payload:{userId,roles,adminId},createdAt:now,
    }));
    return statements;
  }

  prepareAdminStatusChange(
    userId: string,
    expectedStatus: "active" | "suspended",
    nextStatus: "active" | "suspended",
    adminId: string,
    now: number,
  ): D1PreparedStatement[] {
    return [
      this.db.prepare(`UPDATE users SET status=?,updated_at=?
        WHERE id=? AND status=? AND status IN ('active','suspended')
          AND NOT EXISTS (SELECT 1 FROM user_roles WHERE user_id=? AND role='super_admin')`)
        .bind(nextStatus,now,userId,expectedStatus,userId),
      ...publishOutboxIfChanged(this.db,{
        id:ulid(),aggregateId:userId,aggregateType:"User",eventType:"Accounts.UserStatusChanged",
        schemaVersion:1,partitionKey:userId,payload:{userId,status:nextStatus,adminId},createdAt:now,
      }),
    ];
  }
}
