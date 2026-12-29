import { beforeEach, describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { ConflictError, ServiceUnavailableError, TooManyRequestsError, UnauthorizedError } from "@amal/errors";
import type { Env } from "../../../types";
import { AccountsRepository } from "../repositories/accounts.repository";
import { AccountsService } from "../services/accounts.service";
import { generateOtpCode } from "../services/otp";

const workerEnv: Env = {
  DB: env.DB,
  APP_ENV: "test",
  JWT_SECRET: "workers-vitest-test-secret-32-characters-minimum",
  AUTH_PEPPER: "workers-vitest-test-pepper-32-characters-minimum",
};
const meta = { ip: "198.51.100.25", userAgent: "AMAL tests" };
const password = "correct-horse-battery";

function service() {
  return new AccountsService(env.DB, workerEnv);
}

async function expectOtpUnavailable(action: Promise<unknown>) {
  let caught: unknown;
  try {
    await action;
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(ServiceUnavailableError);
  expect((caught as Error).message).toBe("Production OTP delivery is not configured");
}

async function registerAndVerify(phone = "0551234567", displayName = "Test User") {
  const accounts = service();
  const challenge = await accounts.register({
    phone,
    password,
    displayName,
    roles: ["customer", "artisan"],
  }, meta);
  const session = await accounts.verifyOtp({
    challengeId: challenge.challengeId,
    code: "000000",
  }, meta);
  return { accounts, challenge, session };
}

describe("Accounts service", () => {
  it("allows the fixed OTP only in dev and test environments", () => {
    expect(generateOtpCode({ APP_ENV: "dev" })).toBe("000000");
    expect(generateOtpCode({ APP_ENV: "test" })).toBe("000000");
  });

  beforeEach(async () => {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM user_blocks"),
      env.DB.prepare("DELETE FROM sessions"),
      env.DB.prepare("DELETE FROM verification_tokens"),
      env.DB.prepare("DELETE FROM login_attempts"),
      env.DB.prepare("DELETE FROM user_roles"),
      env.DB.prepare("DELETE FROM user_credentials"),
      env.DB.prepare("DELETE FROM users"),
      env.DB.prepare("DELETE FROM _outbox"),
      env.DB.prepare("DELETE FROM _outbox_dlq"),
      env.DB.prepare("DELETE FROM _inbox"),
      env.DB.prepare("DELETE FROM _idempotency"),
    ]);
  });

  it("loads account summaries in D1-safe chunks beyond one hundred IDs", async () => {
    const now = Date.now();
    const ids = Array.from({ length: 205 }, (_, index) => `summary-account-${index}`);
    await env.DB.batch(ids.map((id,index) => env.DB.prepare(`
      INSERT INTO users(id,phone_legacy,display_name,status,created_at,updated_at)
      VALUES(?,?,?,'active',?,?)
    `).bind(id,`legacy-summary-${index}`,`Summary ${index}`,now,now)));
    const summaries = await new AccountsRepository(env.DB).listAccountSummaries(ids);
    expect(summaries).toHaveLength(205);
    expect(new Set(summaries.map(summary=>summary.id)).size).toBe(205);
  });

  it("registers, verifies and publishes the account event atomically", async () => {
    const accounts = service();
    const challenge = await accounts.register({
      phone: "0551234567",
      password,
      displayName: "Test User",
      roles: ["customer", "artisan"],
    }, meta);

    expect(challenge.debugCode).toBe("000000");
    expect(challenge.challengeId).toHaveLength(26);

    const pending = await env.DB.prepare("SELECT status FROM users WHERE phone = ?")
      .bind("+213551234567").first<{ status: string }>();
    expect(pending?.status).toBe("pending_verification");

    const session = await accounts.verifyOtp({ challengeId: challenge.challengeId, code: "000000" }, meta);
    expect(session.tokenType).toBe("Bearer");
    expect(session.expiresIn).toBe(900);
    expect(session.user.roles).toEqual(["artisan", "customer"]);

    const active = await env.DB.prepare("SELECT status, phone_verified_at FROM users WHERE id = ?")
      .bind(session.user.id).first<{ status: string; phone_verified_at: number | null }>();
    expect(active?.status).toBe("active");
    expect(active?.phone_verified_at).not.toBeNull();

    const event = await env.DB.prepare(
      "SELECT event_type FROM _outbox WHERE aggregate_id = ? AND event_type = 'Accounts.UserRegistered'",
    ).bind(session.user.id).first<{ event_type: string }>();
    expect(event?.event_type).toBe("Accounts.UserRegistered");
    const verifiedEvent = await env.DB.prepare(
      "SELECT event_type FROM _outbox WHERE aggregate_id = ? AND event_type = 'Accounts.UserVerified'",
    ).bind(session.user.id).first<{ event_type: string }>();
    expect(verifiedEvent?.event_type).toBe("Accounts.UserVerified");
  });

  it("rejects duplicate phone registration", async () => {
    const accounts = service();
    await accounts.register({ phone: "0551234567", password, displayName: "First", roles: ["customer"] }, meta);
    await expect(accounts.register({
      phone: "+213551234567",
      password,
      displayName: "Second",
      roles: ["artisan"],
    }, meta)).rejects.toBeInstanceOf(ConflictError);
  });

  it("allows email/password login for an active account with a provisioned email", async () => {
    const { accounts, session } = await registerAndVerify();
    await env.DB.prepare("UPDATE users SET email = ? WHERE id = ?")
      .bind("test@example.com", session.user.id).run();
    const login = await accounts.login({ email: "test@example.com", password }, meta);
    expect(login.user.id).toBe(session.user.id);
    expect(login.user.roles).toContain("customer");
  }, 20_000);

  it("logs in, rotates refresh tokens, and revokes the new session on logout", async () => {
    const { accounts, session } = await registerAndVerify();
    const login = await accounts.login({ phone: "0551234567", password }, meta);
    expect(login.user.id).toBe(session.user.id);
    expect(login.refreshToken).not.toBe(session.refreshToken);

    const refreshed = await accounts.refresh(login.refreshToken, meta);
    expect(refreshed.refreshToken).not.toBe(login.refreshToken);
    await expect(accounts.refresh(login.refreshToken, meta)).rejects.toBeInstanceOf(UnauthorizedError);

    await accounts.logout(refreshed.refreshToken);
    await expect(accounts.refresh(refreshed.refreshToken, meta)).rejects.toBeInstanceOf(UnauthorizedError);
  }, 20_000);

  it("upgrades a legacy PBKDF2 hash after successful login", async () => {
    const { session } = await registerAndVerify();
    const salt = new Uint8Array(16).fill(7);
    const material = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(password),
      "PBKDF2",
      false,
      ["deriveBits"],
    );
    const derived = new Uint8Array(await crypto.subtle.deriveBits({
      name: "PBKDF2",
      salt: salt.buffer,
      iterations: 100_000,
      hash: "SHA-256",
    }, material, 256));
    const encode = (bytes: Uint8Array) => {
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
    };
    const legacyHash = "pbkdf2-sha256$100000$" + encode(salt) + "$" + encode(derived);
    await env.DB.prepare("UPDATE user_credentials SET password_hash = ? WHERE user_id = ?")
      .bind(legacyHash, session.user.id).run();

    await service().login({ phone: "0551234567", password }, meta);
    const updated = await env.DB.prepare("SELECT password_hash FROM user_credentials WHERE user_id = ?")
      .bind(session.user.id).first<{ password_hash: string }>();
    const hashParts = updated?.password_hash.split(String.fromCharCode(36));
    expect(hashParts?.[0]).toBe("pbkdf2-sha256-peppered");
    expect(hashParts?.[1]).toBe("100000");
  }, 20_000);

  it("increments wrong-code attempts and locks the challenge after five failures", async () => {
    const accounts = service();
    const challenge = await accounts.register({
      phone: "0551234567",
      password,
      displayName: "Test User",
      roles: ["customer"],
    }, meta);

    for (let attempt = 1; attempt <= 5; attempt += 1) {
      await expect(accounts.verifyOtp({ challengeId: challenge.challengeId, code: "111111" }, meta))
        .rejects.toBeInstanceOf(UnauthorizedError);
      const row = await env.DB.prepare(
        "SELECT attempts, locked_until FROM verification_tokens WHERE id = ?",
      ).bind(challenge.challengeId).first<{ attempts: number; locked_until: number | null }>();
      expect(row?.attempts).toBe(attempt);
      if (attempt === 5) expect(row?.locked_until).toBeGreaterThan(Date.now());
    }

    await accounts.requestOtp({ phone: "0551234567" }, meta);
    await accounts.requestOtp({ phone: "0551234567" }, meta);
    await expect(accounts.requestOtp({ phone: "0551234567" }, meta))
      .rejects.toBeInstanceOf(TooManyRequestsError);
  });

  it("uses independent random six-digit codes for staging bypass challenges", async () => {
    const staging = new AccountsService(env.DB, {
      ...workerEnv,
      APP_ENV: "staging",
      STAGING_OTP_BYPASS: "true",
    });
    const first = await staging.register({
      phone: "0551234501",
      password,
      displayName: "Staging One",
      roles: ["customer"],
    }, meta);
    const second = await staging.register({
      phone: "0551234502",
      password,
      displayName: "Staging Two",
      roles: ["customer"],
    }, { ...meta, ip: "198.51.100.26" });

    expect(first.debugCode).toMatch(/^\d{6}$/);
    expect(second.debugCode).toMatch(/^\d{6}$/);
    expect(first.debugCode).not.toBe("000000");
    expect(second.debugCode).not.toBe("000000");
    expect(first.debugCode).not.toBe(second.debugCode);

    const hashes = await env.DB.prepare(
      "SELECT token_hash FROM verification_tokens WHERE id IN (?, ?) ORDER BY id",
    ).bind(first.challengeId, second.challengeId).all<{ token_hash: string }>();
    expect(hashes.results).toHaveLength(2);
    expect(hashes.results[0].token_hash).not.toBe(hashes.results[1].token_hash);
    await expect(staging.verifyOtp({ challengeId: first.challengeId, code: first.debugCode! }, meta))
      .resolves.toMatchObject({ tokenType: "Bearer" });
    await expect(staging.verifyOtp({ challengeId: second.challengeId, code: second.debugCode! }, {
      ...meta, ip: "198.51.100.26",
    })).resolves.toMatchObject({ tokenType: "Bearer" });
  });

  it("enforces the OTP IP ceiling during registration", async () => {
    const accounts = service();
    for (let index = 0; index < 10; index += 1) {
      await expect(accounts.register({
        phone: `05570000${String(index).padStart(2, "0")}`,
        password,
        displayName: `Register IP ${index}`,
        roles: ["customer"],
      }, { ...meta, ip: "198.51.100.78" })).resolves.toHaveProperty("challengeId");
    }
    await expect(accounts.register({
      phone: "0557000010",
      password,
      displayName: "Register IP blocked",
      roles: ["customer"],
    }, { ...meta, ip: "198.51.100.78" })).rejects.toBeInstanceOf(TooManyRequestsError);
  });

  it("enforces the OTP IP ceiling across distinct phone numbers", async () => {
    const repository = new AccountsRepository(env.DB);
    const { hashOpaqueToken } = await import("../services/crypto");
    for (let index = 0; index < 11; index += 1) {
      const phone = `+2135500000${String(index).padStart(2, "0")}`;
      await repository.createAccount({
        id: `otp-ip-user-${index}`,
        phone,
        displayName: `IP limit ${index}`,
        passwordHash: "not-used-by-this-test",
        roles: ["customer"],
        verification: {
          id: `otp-ip-challenge-${index}`,
          tokenHash: await hashOpaqueToken("seed"),
          expiresAt: Date.now() + 600_000,
        },
        now: Date.now(),
      });
    }

    const accounts = service();
    for (let index = 0; index < 10; index += 1) {
      await expect(accounts.requestOtp({
        phone: `+2135500000${String(index).padStart(2, "0")}`,
      }, { ...meta, ip: "198.51.100.77" })).resolves.toHaveProperty("challengeId");
    }
    await expect(accounts.requestOtp({ phone: "+213550000010" }, {
      ...meta, ip: "198.51.100.77",
    })).rejects.toBeInstanceOf(TooManyRequestsError);
  });

  it("rejects expired, consumed and locked OTP challenges", async () => {
    const accounts = service();
    const expired = await accounts.register({
      phone: "0551234601", password, displayName: "Expired", roles: ["customer"],
    }, { ...meta, ip: "198.51.100.31" });
    await env.DB.prepare("UPDATE verification_tokens SET expires_at = ? WHERE id = ?")
      .bind(Date.now() - 1, expired.challengeId).run();
    await expect(accounts.verifyOtp({ challengeId: expired.challengeId, code: "000000" }, {
      ...meta, ip: "198.51.100.31",
    })).rejects.toBeInstanceOf(UnauthorizedError);

    const consumed = await accounts.register({
      phone: "0551234602", password, displayName: "Consumed", roles: ["customer"],
    }, { ...meta, ip: "198.51.100.32" });
    await env.DB.prepare("UPDATE verification_tokens SET consumed_at = ? WHERE id = ?")
      .bind(Date.now(), consumed.challengeId).run();
    await expect(accounts.verifyOtp({ challengeId: consumed.challengeId, code: "000000" }, {
      ...meta, ip: "198.51.100.32",
    })).rejects.toBeInstanceOf(UnauthorizedError);

    const locked = await accounts.register({
      phone: "0551234603", password, displayName: "Locked", roles: ["customer"],
    }, { ...meta, ip: "198.51.100.33" });
    await env.DB.prepare("UPDATE verification_tokens SET locked_until = ? WHERE id = ?")
      .bind(Date.now() + 60 * 60 * 1000, locked.challengeId).run();
    await expect(accounts.verifyOtp({ challengeId: locked.challengeId, code: "000000" }, {
      ...meta, ip: "198.51.100.33",
    })).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it("locks an account after five failed logins and enforces the IP ceiling", async () => {
    const accounts = service();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await expect(accounts.login({ phone: "0551234567", password }, meta))
        .rejects.toBeInstanceOf(UnauthorizedError);
    }
    await expect(accounts.login({ phone: "0551234567", password }, meta))
      .rejects.toBeInstanceOf(TooManyRequestsError);

    for (let attempt = 0; attempt < 10; attempt += 1) {
      const phone = `055000000${attempt}`;
      await expect(accounts.login({ phone, password }, { ...meta, ip: "198.51.100.99" }))
        .rejects.toBeInstanceOf(UnauthorizedError);
    }
    await expect(accounts.login({ phone: "0550000010", password }, { ...meta, ip: "198.51.100.99" }))
      .rejects.toBeInstanceOf(TooManyRequestsError);
  });

  it("enforces the account failure ceiling atomically across concurrent IPs", async () => {
    const accounts = service();
    const attempts = await Promise.all(Array.from({ length: 6 }, async (_, index) => {
      try {
        await accounts.login({ phone: "0551234567", password }, {
          ...meta,
          ip: `198.51.100.${index + 1}`,
        });
        return "success";
      } catch (error) {
        if (error instanceof TooManyRequestsError) return "limited";
        if (error instanceof UnauthorizedError) return "unauthorized";
        throw error;
      }
    }));

    expect(attempts.filter(result => result === "unauthorized")).toHaveLength(5);
    expect(attempts.filter(result => result === "limited")).toHaveLength(1);
  });

  it("creates and removes global user blocks with ownership-scoped queries", async () => {
    await env.DB.batch([
      env.DB.prepare("INSERT INTO users (id, phone, display_name, status, created_at, updated_at) VALUES (?, ?, ?, 'active', ?, ?)")
        .bind("01ARZ3NDEKTSV4RRFFQ69G5FAV", "+213551111111", "Blocker", Date.now(), Date.now()),
      env.DB.prepare("INSERT INTO users (id, phone, display_name, status, created_at, updated_at) VALUES (?, ?, ?, 'active', ?, ?)")
        .bind("01ARZ3NDEKTSV4RRFFQ69G5FAW", "+213552222222", "Blocked", Date.now(), Date.now()),
    ]);
    const repository = new AccountsRepository(env.DB);
    await repository.blockUser("01ARZ3NDEKTSV4RRFFQ69G5FAV", "01ARZ3NDEKTSV4RRFFQ69G5FAW", "spam");
    expect(await repository.hasUserBlock("01ARZ3NDEKTSV4RRFFQ69G5FAV", "01ARZ3NDEKTSV4RRFFQ69G5FAW")).toBe(true);
    await expect(repository.blockUser("01ARZ3NDEKTSV4RRFFQ69G5FAV", "01ARZ3NDEKTSV4RRFFQ69G5FAW"))
      .rejects.toThrow();
    expect(await repository.unblockUser("01ARZ3NDEKTSV4RRFFQ69G5FAV", "01ARZ3NDEKTSV4RRFFQ69G5FAW")).toBe(true);
    expect(await repository.hasUserBlock("01ARZ3NDEKTSV4RRFFQ69G5FAV", "01ARZ3NDEKTSV4RRFFQ69G5FAW")).toBe(false);
    expect(await repository.unblockUser("01ARZ3NDEKTSV4RRFFQ69G5FAV", "01ARZ3NDEKTSV4RRFFQ69G5FAW")).toBe(false);
    const events = await env.DB.prepare(
      "SELECT event_type FROM _outbox WHERE aggregate_id = ? AND event_type IN ('Accounts.UserBlocked', 'Accounts.UserUnblocked') ORDER BY event_type",
    ).bind("01ARZ3NDEKTSV4RRFFQ69G5FAV").all<{ event_type: string }>();
    expect(events.results.map(row => row.event_type)).toEqual(["Accounts.UserBlocked", "Accounts.UserUnblocked"]);
  });
  it("rejects unavailable OTP delivery, invalid phone input and verified-account OTP requests", async () => {
    const accounts = service();
    await expect(accounts.register({
      phone: "invalid",
      password,
      displayName: "Bad Phone",
      roles: ["customer"],
    }, meta)).rejects.toThrow();

    const staging = new AccountsService(env.DB, {
      ...workerEnv,
      APP_ENV: "staging",
    });
    const production = new AccountsService(env.DB, {
      ...workerEnv,
      APP_ENV: "production",
    });
    await expectOtpUnavailable(production.register({
      phone: "0551234567",
      password,
      displayName: "Production",
      roles: ["customer"],
    }, meta));
    await expectOtpUnavailable(production.requestOtp({ phone: "0553333333" }, meta));
    await expectOtpUnavailable(production.verifyOtp({
      challengeId: "nonexistent-production-challenge",
      code: "000000",
    }, meta));

    const productionWithSender = new AccountsService(env.DB, {
      ...workerEnv,
      APP_ENV: "production",
    });
    Object.defineProperty(productionWithSender, "otpSender", {
      value: { available: true, send: async (_phone: string, code: string) => code },
    });
    const productionChallenge = await productionWithSender.register({
      phone: "0551234599",
      password,
      displayName: "Production no debug",
      roles: ["customer"],
    }, { ...meta, ip: "198.51.100.29" });
    expect(Object.hasOwn(productionChallenge, "debugCode")).toBe(false);
    await expectOtpUnavailable(staging.register({
      phone: "0551234567",
      password,
      displayName: "Staging",
      roles: ["customer"],
    }, meta));

    const pending = service();
    await pending.register({
      phone: "0553333333",
      password,
      displayName: "Pending",
      roles: ["customer"],
    }, meta);
    await expectOtpUnavailable(staging.requestOtp({ phone: "0553333333" }, meta));

    const { accounts: activeAccounts } = await registerAndVerify();
    await expect(activeAccounts.requestOtp({ phone: "0551234567" }, meta))
      .rejects.toBeInstanceOf(ConflictError);
    await expect(activeAccounts.requestOtp({ phone: "0559999999" }, meta))
      .rejects.toThrow();
  });

  it("returns account details and rejects refresh after suspension", async () => {
    const { accounts, session } = await registerAndVerify();
    const profile = await accounts.me(session.user.id);
    expect(profile.phone).toBe("+213551234567");
    expect(profile.roles).toEqual(["artisan", "customer"]);

    await env.DB.prepare("UPDATE users SET status = 'suspended' WHERE id = ?")
      .bind(session.user.id).run();
    await expect(accounts.refresh(session.refreshToken, meta))
      .rejects.toBeInstanceOf(UnauthorizedError);
    await expect(accounts.me("01ARZ3NDEKTSV4RRFFQ69G5FAZ"))
      .rejects.toThrow();
  }, 20_000);

  it("validates block ownership, duplicate blocks and scheduled cleanup", async () => {
    const { accounts, session } = await registerAndVerify("0551111111", "Blocker");
    const other = await registerAndVerify("0552222222", "Blocked");
    await expect(accounts.blockUser(session.user.id, session.user.id))
      .rejects.toThrow();
    await expect(accounts.blockUser(session.user.id, "01ARZ3NDEKTSV4RRFFQ69G5FAZ"))
      .rejects.toThrow();

    await accounts.blockUser(session.user.id, other.session.user.id, "abuse");
    await expect(accounts.blockUser(session.user.id, other.session.user.id, "duplicate"))
      .rejects.toBeInstanceOf(ConflictError);
    expect(await accounts.hasUserBlock(session.user.id, other.session.user.id)).toBe(true);
    expect(await accounts.unblockUser(session.user.id, other.session.user.id)).toBe(true);
    expect(await accounts.unblockUser(session.user.id, other.session.user.id)).toBe(false);
    await accounts.runMaintenance(Date.now() + 31 * 24 * 60 * 60 * 1000);
  }, 20_000);

});
