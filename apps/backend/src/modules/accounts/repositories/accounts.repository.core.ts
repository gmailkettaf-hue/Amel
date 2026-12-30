import { ulid } from "ulid";
import { ConflictError } from "@amal/errors";
import { publishOutbox } from "@amal/events";
import { retrySqliteBusy } from "./accounts.repository.types";
import type { AccountRow, CredentialRow } from "./accounts.repository.types";

export class AccountsRepositoryCore {
  constructor(protected readonly db: D1Database) {}

  findUserByPhone(phone: string): Promise<AccountRow | null> {
    return this.db.prepare(
      "SELECT id, phone, display_name, status, phone_verified_at, created_at, updated_at FROM users WHERE phone = ? LIMIT 1",
    ).bind(phone).first<AccountRow>();
  }

  findUserByEmail(email: string): Promise<AccountRow | null> {
    return this.db.prepare(
      "SELECT id, phone, display_name, status, phone_verified_at, created_at, updated_at FROM users WHERE email = ? LIMIT 1",
    ).bind(email).first<AccountRow>();
  }

  getUserById(userId: string): Promise<AccountRow | null> {
    return this.db.prepare(
      "SELECT id, phone, display_name, status, phone_verified_at, created_at, updated_at FROM users WHERE id = ? LIMIT 1",
    ).bind(userId).first<AccountRow>();
  }

  getCredential(userId: string): Promise<CredentialRow | null> {
    return this.db.prepare(
      "SELECT user_id, password_hash FROM user_credentials WHERE user_id = ? LIMIT 1",
    ).bind(userId).first<CredentialRow>();
  }

  async getRoles(userId: string): Promise<string[]> {
    const result = await this.db.prepare(
      "SELECT role FROM user_roles WHERE user_id = ? ORDER BY role",
    ).bind(userId).all<{ role: string }>();
    return result.results.map(row => row.role);
  }

  async createAdminManagedArtisan(input: { id: string; displayName: string; commune: string; addressText: string | null; bio: string | null; yearsExperience: number; email?: string | null; passwordHash?: string | null; now: number }): Promise<void> {
    if (input.email && await this.findUserByEmail(input.email)) {
      throw new ConflictError("An account with this email already exists");
    }
    const statements = [
      this.db.prepare("INSERT INTO users (id, phone_legacy, phone, display_name, status, created_at, updated_at, email) VALUES (?, ?, NULL, ?, 'active', ?, ?, ?)")
        .bind(input.id, `legacy-admin:${input.id}`, input.displayName, input.now, input.now, input.email ?? null),
      this.db.prepare("INSERT INTO user_roles (user_id, role, assigned_at) VALUES (?, 'artisan', ?)")
        .bind(input.id, input.now),
      this.db.prepare("INSERT INTO artisan_profiles (user_id, display_name, bio, commune, address_text, years_experience, approval_status, is_available, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?)")
        .bind(input.id, input.displayName, input.bio, input.commune, input.addressText, input.yearsExperience, input.now, input.now),
      ...(input.passwordHash ? [this.db.prepare("INSERT INTO user_credentials (user_id, password_hash, password_updated_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?)")
        .bind(input.id, input.passwordHash, input.now, input.now, input.now)] : []),
      ...publishOutbox(this.db, {
        id: ulid(), aggregateId: input.id, aggregateType: "User",
        eventType: "Accounts.AdminManagedArtisanCreated", schemaVersion: 1,
        partitionKey: input.id, payload: { userId: input.id, createdByAdmin: true },
        createdAt: input.now,
      }),
    ];
    await retrySqliteBusy(() => this.db.batch(statements));
  }

  async createAccount(input: {
    id: string;
    phone: string;
    displayName: string;
    passwordHash: string;
    roles: string[];
    verification: { id: string; tokenHash: string; expiresAt: number };
    now: number;
  }): Promise<void> {
    const statements = [
      this.db.prepare(
        "INSERT INTO users (id, phone_legacy, phone, display_name, status, created_at, updated_at) VALUES (?, ?, ?, ?, 'pending_verification', ?, ?)",
      ).bind(input.id, input.phone, input.phone, input.displayName, input.now, input.now),
      this.db.prepare(
        "INSERT INTO user_credentials (user_id, password_hash, password_updated_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
      ).bind(input.id, input.passwordHash, input.now, input.now, input.now),
      ...input.roles.map(role => this.db.prepare(
        "INSERT INTO user_roles (user_id, role, assigned_at) VALUES (?, ?, ?)",
      ).bind(input.id, role, input.now)),
      this.db.prepare(
        "INSERT INTO verification_tokens (id, user_id, phone, token_hash, purpose, attempts, expires_at, created_at) VALUES (?, ?, ?, ?, 'phone_verification', 0, ?, ?)",
      ).bind(input.verification.id, input.id, input.phone, input.verification.tokenHash, input.verification.expiresAt, input.now),
      ...publishOutbox(this.db, {
        id: ulid(),
        aggregateId: input.id,
        aggregateType: "User",
        eventType: "Accounts.UserRegistered",
        schemaVersion: 1,
        partitionKey: input.id,
        payload: { userId: input.id, roles: input.roles },
        createdAt: input.now,
      }),
    ];
    await retrySqliteBusy(() => this.db.batch(statements));
  }

  async findActiveUserByEmail(email: string): Promise<AccountRow | null> {
    return this.db.prepare(
      "SELECT id, phone, display_name, status, phone_verified_at, created_at, updated_at FROM users WHERE lower(email) = lower(?) AND status = 'active' LIMIT 1",
    ).bind(email.trim().toLowerCase()).first<AccountRow>();
  }

  async listAccountSummaries(userIds: string[]): Promise<Array<{id:string;display_name:string;status:string}>> {
    const uniqueIds = [...new Set(userIds)];
    if (uniqueIds.length === 0) return [];
    const summaries: Array<{id:string;display_name:string;status:string}> = [];
    // D1 permits at most 100 bound parameters per statement.
    for (let offset = 0; offset < uniqueIds.length; offset += 100) {
      const chunk = uniqueIds.slice(offset, offset + 100);
      const placeholders = chunk.map(() => "?").join(",");
      const result = await this.db.prepare(
        `SELECT id,display_name,status FROM users WHERE id IN (${placeholders})`,
      ).bind(...chunk).all<{id:string;display_name:string;status:string}>();
      summaries.push(...result.results);
    }
    return summaries;
  }

  async getAccount(userId: string): Promise<{ user: AccountRow; roles: string[] } | null> {
    const user = await this.getUserById(userId);
    if (!user) return null;
    return { user, roles: await this.getRoles(userId) };
  }
}
