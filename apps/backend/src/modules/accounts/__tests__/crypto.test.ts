import { describe, expect, it } from "vitest";
import { createOtpSender } from "../services/otp";
import {
  constantTimeEqual,
  createOpaqueToken,
  hashOpaqueToken,
  hashPassword,
  passwordNeedsRehash,
  signAccessToken,
  verifyAccessToken,
  verifyPassword,
} from "../services/crypto";

describe("Accounts cryptography", () => {
  it("hashes passwords with a salted, versioned PBKDF2 format", async () => {
    const encoded = await hashPassword("correct-horse-battery");
    expect(encoded).toMatch(/^pbkdf2-sha256\$600000\$/);
    expect(await verifyPassword("correct-horse-battery", encoded)).toBe(true);
    expect(await verifyPassword("wrong-password-value", encoded)).toBe(false);
    expect(await verifyPassword("anything", "plain-text-password")).toBe(false);
  }, 15_000);

  it("detects legacy password hashes that need upgrading", () => {
    expect(passwordNeedsRehash("pbkdf2-sha256$600000$abc$def")).toBe(false);
    expect(passwordNeedsRehash("pbkdf2-sha256$100000$abc$def")).toBe(true);
    expect(passwordNeedsRehash("unknown$600000$abc$def")).toBe(true);
  });

  it("creates opaque refresh tokens and stores only their digest", async () => {
    const token = createOpaqueToken();
    const digest = await hashOpaqueToken(token);
    expect(token).toHaveLength(43);
    expect(digest).toHaveLength(43);
    expect(digest).not.toBe(token);
    expect(await hashOpaqueToken(token)).toBe(digest);
  });

  it("signs and verifies 15-minute HS256 access tokens", async () => {
    const now = 1_800_000_000_000;
    const { token, expiresIn } = await signAccessToken(
      "01ARZ3NDEKTSV4RRFFQ69G5FAV",
      ["customer", "artisan"],
      "unit-test-jwt-secret-with-at-least-32-characters",
      now,
    );
    expect(expiresIn).toBe(900);
    expect(await verifyAccessToken(token, "unit-test-jwt-secret-with-at-least-32-characters", now))
      .toEqual({ userId: "01ARZ3NDEKTSV4RRFFQ69G5FAV", roles: ["customer", "artisan"] });
    expect(await verifyAccessToken(token, "wrong-secret-with-at-least-32-characters", now)).toBeNull();
    expect(await verifyAccessToken(token, "unit-test-jwt-secret-with-at-least-32-characters", now + 901_000)).toBeNull();

    const parts = token.split(".");
    parts[1] = parts[1].slice(0, -1) + (parts[1].endsWith("a") ? "b" : "a");
    expect(await verifyAccessToken(parts.join("."), "unit-test-jwt-secret-with-at-least-32-characters", now)).toBeNull();
  });

  it("compares byte arrays without early length-based equality", () => {
    expect(constantTimeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 3]))).toBe(true);
    expect(constantTimeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 4]))).toBe(false);
    expect(constantTimeEqual(new Uint8Array([1]), new Uint8Array([1, 0]))).toBe(false);
  });
});

describe("OTP sender boundary", () => {
  it("exposes the deterministic code only in dev and test", async () => {
    const development = createOtpSender({ APP_ENV: "dev" });
    expect(development.available).toBe(true);
    await expect(development.send("+213551234567", "000000")).resolves.toBe("000000");

    const testing = createOtpSender({ APP_ENV: "test" });
    expect(testing.available).toBe(true);

    const production = createOtpSender({ APP_ENV: "production" });
    expect(production.available).toBe(false);
    await expect(production.send("+213551234567", "000000"))
      .rejects.toThrow("A production OTP provider must be configured before release");
  });
});
