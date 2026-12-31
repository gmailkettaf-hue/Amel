import { describe, expect, it } from "vitest";
import { isAmalSession, parseAmalSession, StaleSessionRequestError, isStaleSessionRequest } from "./session";

const validSession = {
  accessToken: "access-token",
  tokenType: "Bearer" as const,
  expiresIn: 900,
  user: {
    id: "01JABCDEF0123456789ABCDEFG",
    phone: "+213555123456",
    displayName: "AMAL User",
    roles: ["customer"],
  },
};

describe("AMAL session runtime validation", () => {
  it("accepts a complete valid session", () => {
    expect(isAmalSession(validSession)).toBe(true);
    expect(parseAmalSession(validSession)).toEqual(validSession);
  });

  it("strips a legacy refresh token from the public client session", () => {
    const parsed = parseAmalSession({ ...validSession, refreshToken: "r".repeat(48) });
    expect(parsed).toEqual(validSession);
    expect("refreshToken" in parsed).toBe(false);
  });

  it.each([
    null,
    [],
    {},
    { ...validSession, accessToken: "" },
    { ...validSession, refreshToken: "" },
    { ...validSession, tokenType: "Basic" },
    { ...validSession, expiresIn: Number.NaN },
    { ...validSession, expiresIn: 0 },
    { ...validSession, user: null },
    { ...validSession, user: { ...validSession.user, id: "" } },
    { ...validSession, user: { ...validSession.user, displayName: "   " } },
    { ...validSession, user: { ...validSession.user, roles: ["customer", "customer"] } },
    { ...validSession, user: { ...validSession.user, phone: 123 } },
    { ...validSession, user: { ...validSession.user, roles: [] } },
    { ...validSession, user: { ...validSession.user, roles: ["customer", 7] } },
  ])("rejects malformed session payloads", value => {
    expect(isAmalSession(value)).toBe(false);
    expect(() => parseAmalSession(value)).toThrow("استجابة جلسة الدخول غير صالحة");
  });

  it("identifies stale session errors without matching unrelated errors", () => {
    expect(isStaleSessionRequest(new StaleSessionRequestError())).toBe(true);
    expect(isStaleSessionRequest(new Error("stale"))).toBe(false);
  });
});
