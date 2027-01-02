import { describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { ulid } from "ulid";

describe("foundation D1 migrations", () => {
  it("creates the outbox, inbox, DLQ and idempotency tables", async () => {
    const result = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN (?, ?, ?, ?) ORDER BY name",
    ).bind("_outbox", "_inbox", "_outbox_dlq", "_idempotency").all<{ name: string }>();

    expect(result.results.map(row => row.name)).toEqual([
      "_idempotency",
      "_inbox",
      "_outbox",
      "_outbox_dlq",
    ]);
  });

  it("creates all Accounts-owned tables", async () => {
    const result = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ORDER BY name",
    ).bind(
      "users", "user_credentials", "sessions", "user_roles", "verification_tokens",
      "login_attempts", "user_blocks", "owner_bootstrap_lock", "owner_bootstrap_audit",
      "firebase_auth_attempts", "auth_handoff_codes",
    ).all<{ name: string }>();
    expect(result.results.map(row => row.name)).toEqual([
      "auth_handoff_codes",
      "firebase_auth_attempts",
      "login_attempts",
      "owner_bootstrap_audit",
      "owner_bootstrap_lock",
      "sessions",
      "user_blocks",
      "user_credentials",
      "user_roles",
      "users",
      "verification_tokens",
    ]);
  });

  it("creates and seeds the bilingual Catalog tables and FTS5 index", async () => {
    const categories = await env.DB.prepare("SELECT COUNT(*) AS total FROM service_categories")
      .first<{ total: number }>();
    const items = await env.DB.prepare("SELECT COUNT(*) AS total FROM service_items")
      .first<{ total: number }>();
    const fts = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'catalog_search_fts'",
    ).first<{ name: string }>();
    expect(categories?.total).toBe(12);
    expect(items?.total).toBe(24);
    expect(fts?.name).toBe("catalog_search_fts");
  });

  it("enforces valid outbox and inbox states", async () => {
    await expect(env.DB.prepare(
      "INSERT INTO _outbox (id, aggregate_id, aggregate_type, event_type, partition_key, payload, created_at, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    ).bind("bad-status", "a1", "User", "Test.Event", "a1", "{}", Date.now(), "unknown").run()).rejects.toThrow();
  });

  it("creates the additive social-platform tables", async () => {
    const result = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name IN (?, ?, ?, ?, ?)",
    ).bind("customer_favorites", "conversation_hidden", "support_cases", "support_case_messages", "support_case_status_history").all<{ name: string }>();
    expect(result.results.map(row => row.name).sort()).toEqual([
      "conversation_hidden",
      "customer_favorites",
      "support_case_messages",
      "support_case_status_history",
      "support_cases",
    ]);
  });

  it("adds artisan profile approval fields and auditable review history", async () => {
    const columns = await env.DB.prepare("PRAGMA table_info(artisan_profiles)").all<{ name: string }>();
    expect(columns.results.map(column => column.name)).toEqual(expect.arrayContaining([
      "approval_status", "approval_reason", "reviewed_at", "reviewed_by",
    ]));
    const history = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='artisan_profile_review_history'",
    ).first<{ name: string }>();
    expect(history?.name).toBe("artisan_profile_review_history");
    const trigger = await env.DB.prepare(
      "SELECT sql FROM sqlite_master WHERE type='trigger' AND name='trg_user_roles_create_artisan_profile'",
    ).first<{ sql: string }>();
    expect(trigger?.sql).toContain("'pending'");
  });


  it("creates organization tenancy, membership, OIDC metadata and immutable audit schema", async () => {
    const tables = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name IN (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ).bind("organizations","organization_memberships","organization_oidc_providers","external_identities","organization_audit_heads","organization_audit_events","organization_oidc_transactions","organization_work_orders","organization_work_order_comments","organization_invoices","organization_invoice_lines").all<{name:string}>();
    expect(tables.results.map(row=>row.name).sort()).toEqual([
      "external_identities","organization_audit_events","organization_audit_heads",
      "organization_invoice_lines","organization_invoices","organization_memberships",
      "organization_oidc_providers","organization_oidc_transactions",
      "organization_work_order_comments","organization_work_orders","organizations",
    ]);
    const triggers = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type='trigger' AND name IN (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ).bind(
      "trg_organizations_create_audit_head",
      "trg_org_audit_events_no_update",
      "trg_org_audit_events_no_delete",
      "trg_org_audit_events_validate_insert",
      "trg_org_audit_events_advance_head",
      "trg_org_audit_heads_validate_update",
      "trg_org_audit_heads_no_delete",
      "trg_org_oidc_transactions_protect_pending",
      "trg_org_oidc_transactions_no_reuse",
      "trg_org_invoice_issued_at_immutable",
      "trg_org_invoice_issued_immutable",
      "trg_org_invoice_lines_final_immutable",
      "trg_org_invoice_no_delete_final",
      "trg_org_invoice_lines_no_update_final",
      "trg_org_invoice_lines_no_delete_final",
      "trg_org_invoice_status_transition",
      "trg_org_work_order_assignee_validate_insert",
      "trg_org_work_order_assignee_validate_update",
      "trg_org_membership_removal_unassign_work",
      "trg_org_membership_suspension_unassign_work",
    ).all<{name:string}>();
    expect(triggers.results.map(row=>row.name).sort()).toEqual([
      "trg_org_audit_events_advance_head","trg_org_audit_events_no_delete","trg_org_audit_events_no_update",
      "trg_org_audit_events_validate_insert","trg_org_audit_heads_no_delete","trg_org_audit_heads_validate_update",
      "trg_org_invoice_issued_at_immutable","trg_org_invoice_issued_immutable",
      "trg_org_invoice_lines_final_immutable","trg_org_invoice_lines_no_delete_final",
      "trg_org_invoice_lines_no_update_final","trg_org_invoice_no_delete_final",
      "trg_org_invoice_status_transition","trg_org_membership_removal_unassign_work",
      "trg_org_membership_suspension_unassign_work","trg_org_oidc_transactions_no_reuse",
      "trg_org_oidc_transactions_protect_pending",
      "trg_org_work_order_assignee_validate_insert","trg_org_work_order_assignee_validate_update",
      "trg_organizations_create_audit_head",
    ]);
  });

  it("enforces a single active organization owner at the database boundary", async () => {
    const index = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type='index' AND name='idx_org_single_active_owner'",
    ).first<{name:string}>();
    expect(index?.name).toBe("idx_org_single_active_owner");

    const suffix = Date.now().toString(36);
    const firstOwner = `owner-a-${suffix}`;
    const secondOwner = `owner-b-${suffix}`;
    const organizationId = `organization-${suffix}`;
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare("INSERT INTO users(id,phone_legacy,phone,email,display_name,status,created_at,updated_at) VALUES(?,?,NULL,?,?,'active',?,?)")
        .bind(firstOwner,`legacy:${firstOwner}`,`${firstOwner}@example.invalid`,"First owner",now,now),
      env.DB.prepare("INSERT INTO users(id,phone_legacy,phone,email,display_name,status,created_at,updated_at) VALUES(?,?,NULL,?,?,'active',?,?)")
        .bind(secondOwner,`legacy:${secondOwner}`,`${secondOwner}@example.invalid`,"Second owner",now,now),
      env.DB.prepare("INSERT INTO organizations(id,slug,name,status,created_by,created_at,updated_at) VALUES(?,?,?,'active',?,?,?)")
        .bind(organizationId,`single-owner-${suffix}`,"Single owner invariant",firstOwner,now,now),
      env.DB.prepare("INSERT INTO organization_memberships(organization_id,user_id,role,status,created_at,updated_at) VALUES(?,?,'owner','active',?,?)")
        .bind(organizationId,firstOwner,now,now),
    ]);
    await expect(env.DB.prepare(
      "INSERT INTO organization_memberships(organization_id,user_id,role,status,created_at,updated_at) VALUES(?,?,'owner','active',?,?)",
    ).bind(organizationId,secondOwner,now,now).run()).rejects.toThrow(/unique/i);
  });

  it("creates an append-only audit ledger with actor, target and request ID", async () => {
    const table = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='audit_events'")
      .first<{ name: string }>();
    expect(table?.name).toBe("audit_events");
    const id = ulid(), now = Date.now();
    await env.DB.prepare(`INSERT INTO audit_events
      (id,actor_user_id,action,target_type,target_id,request_id,metadata_json,created_at)
      VALUES(?,?,?,?,?,?,?,?)`)
      .bind(id,"01ARZ3NDEKTSV4RRFFQ69G5FC1","account.roles.updated","user","01ARZ3NDEKTSV4RRFFQ69G5FC2","migration-test-request","{}",now).run();
    await expect(env.DB.prepare("UPDATE audit_events SET action='tampered' WHERE id=?").bind(id).run()).rejects.toThrow();
    await expect(env.DB.prepare("DELETE FROM audit_events WHERE id=?").bind(id).run()).rejects.toThrow();
    const stored = await env.DB.prepare("SELECT action,request_id FROM audit_events WHERE id=?")
      .bind(id).first<{ action: string; request_id: string }>();
    expect(stored).toEqual({ action: "account.roles.updated", request_id: "migration-test-request" });
  });


  it("creates Jobs listings and applications without salary fields", async () => {
    const listings = await env.DB.prepare("PRAGMA table_info(job_listings)").all<{ name: string }>();
    const applications = await env.DB.prepare("PRAGMA table_info(job_applications)").all<{ name: string }>();
    expect(listings.results.map(column => column.name)).toEqual(expect.arrayContaining(["title","description","occupation","requirements","wilaya","commune","work_arrangement","published_at","expires_at","publisher_type","publisher_id"]));
    expect(listings.results.map(column => column.name).some(name => /salary|wage|pay/i.test(name))).toBe(false);
    expect(applications.results.map(column => column.name)).toEqual(expect.arrayContaining(["job_id","candidate_user_id","cover_note","status"]));
  });

  it("keeps the complete migration chain referentially consistent", async () => {
    const violations = await env.DB.prepare("PRAGMA foreign_key_check").all<{
      table: string;
      rowid: number | null;
      parent: string;
      fkid: number;
    }>();
    expect(violations.results).toEqual([]);
  });

  it("installs the additive identity and event-integrity schema", async () => {
    const userColumns = await env.DB.prepare("PRAGMA table_info(users)").all<{
      name: string;
      notnull: number;
    }>();
    const userColumnNames = userColumns.results.map(column => column.name);
    expect(userColumnNames).toContain("phone");
    expect(userColumnNames).toContain("email");
    expect(userColumnNames).toContain("phone_legacy");
    expect(userColumns.results.find(column => column.name === "phone")?.notnull).toBe(0);

    const socialUserId = "01TESTSOCIALUSER000000000001";
    await env.DB.prepare(
      "INSERT INTO users (id, phone_legacy, phone, email, display_name, status, created_at, updated_at) VALUES (?, ?, NULL, ?, ?, 'active', ?, ?)",
    ).bind(socialUserId, `legacy-social:${socialUserId}`, "social-migration-test@example.invalid", "Social test", Date.now(), Date.now()).run();
    const socialUser = await env.DB.prepare("SELECT phone FROM users WHERE id = ?").bind(socialUserId).first<{ phone: string | null }>();
    expect(socialUser?.phone).toBeNull();
    await env.DB.prepare("DELETE FROM users WHERE id = ?").bind(socialUserId).run();

    const emailIndexes = await env.DB.prepare("PRAGMA index_list(users)").all<{
      name: string;
      unique: number;
      partial: number;
    }>();
    expect(emailIndexes.results).toContainEqual(
      expect.objectContaining({ name: "idx_users_email", unique: 1, partial: 1 }),
    );

    const dlqColumns = await env.DB.prepare("PRAGMA table_info(_outbox_dlq)").all<{ name: string }>();
    expect(dlqColumns.results.map(column => column.name)).toContain("partition_key");

    const advertisingColumns = await env.DB.prepare("PRAGMA table_info(advertising_events)").all<{ name: string }>();
    expect(advertisingColumns.results.map(column => column.name)).toContain("event_nonce");

    const integrityObjects = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE name IN (?, ?, ?, ?)",
    ).bind(
      "advertising_event_rate_limits",
      "idx_advertising_events_nonce",
      "reel_publication_audit",
      "idx_reel_publication_audit_reel",
    ).all<{ name: string }>();
    expect(integrityObjects.results.map(row => row.name).sort()).toEqual([
      "advertising_event_rate_limits",
      "idx_advertising_events_nonce",
      "idx_reel_publication_audit_reel",
      "reel_publication_audit",
    ]);
  });
});
