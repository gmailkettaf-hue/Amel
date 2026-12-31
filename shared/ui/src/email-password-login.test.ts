import { describe, expect, it } from "vitest";
import { hasVerifiedFirebaseEmail, isAlgerianPhoneLoginIdentifier, parseFirebaseAuthResult } from "./email-password-login";

describe("Firebase authentication response validation", () => {
  it("accepts a structured Firebase response", () => {
    expect(parseFirebaseAuthResult({ idToken: "firebase-token" })).toEqual({ idToken: "firebase-token" });
  });

  it("rejects non-object and malformed error responses", () => {
    expect(() => parseFirebaseAuthResult(null)).toThrow("استجابة Firebase غير صالحة");
    expect(() => parseFirebaseAuthResult({ error: "INVALID" })).toThrow("استجابة Firebase غير صالحة");
    expect(() => parseFirebaseAuthResult({ error: { message: 42 } })).toThrow("استجابة Firebase غير صالحة");
    expect(() => parseFirebaseAuthResult({ idToken: "" })).toThrow("استجابة Firebase غير صالحة");
    expect(() => parseFirebaseAuthResult({ email: 12 })).toThrow("استجابة Firebase غير صالحة");
    expect(() => parseFirebaseAuthResult({ users: "invalid" })).toThrow("استجابة Firebase غير صالحة");
  });

  it("requires an explicitly verified user in the lookup response", () => {
    expect(hasVerifiedFirebaseEmail(parseFirebaseAuthResult({ users: [{ emailVerified: true }] }))).toBe(true);
    expect(hasVerifiedFirebaseEmail(parseFirebaseAuthResult({ users: [{ emailVerified: false }] }))).toBe(false);
    expect(hasVerifiedFirebaseEmail(parseFirebaseAuthResult({ users: "invalid" }))).toBe(false);
    expect(hasVerifiedFirebaseEmail(parseFirebaseAuthResult({ users: [null, { emailVerified: "true" }] }))).toBe(false);
  });
});


describe("Algerian phone login identifier", () => {
  it("accepts supported local and international mobile formats", () => {
    expect(isAlgerianPhoneLoginIdentifier("0551234567")).toBe(true);
    expect(isAlgerianPhoneLoginIdentifier("+213551234567")).toBe(true);
    expect(isAlgerianPhoneLoginIdentifier("0661234567")).toBe(true);
    expect(isAlgerianPhoneLoginIdentifier("0771234567")).toBe(true);
  });

  it("rejects malformed, landline and email identifiers", () => {
    expect(isAlgerianPhoneLoginIdentifier("021123456")).toBe(false);
    expect(isAlgerianPhoneLoginIdentifier("055123456")).toBe(false);
    expect(isAlgerianPhoneLoginIdentifier("05512345678")).toBe(false);
    expect(isAlgerianPhoneLoginIdentifier("user@example.com")).toBe(false);
  });
});
