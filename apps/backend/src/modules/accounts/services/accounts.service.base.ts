import { ulid } from "ulid";
import { BadRequestError, ServiceUnavailableError, TooManyRequestsError } from "@amal/errors";
import type { Env } from "../../../types";
import { createOpaqueToken, hashOpaqueToken, signAccessToken } from "./crypto";
import { createOtpSender, generateOtpCode, OTP_TTL_MS } from "./otp";
import { AccountsRepository, type AccountRow, type SessionInput } from "../repositories/accounts.repository";
import type { RequestMeta, SessionResponse } from "./accounts.service.types";

const FIFTEEN_MINUTES = 15 * 60 * 1000;
const SESSION_TTL = 30 * 24 * 60 * 60 * 1000;

export class AccountsServiceBase {
  protected readonly repository: AccountsRepository;
  protected readonly otpSender;
  constructor(db: D1Database, protected readonly env: Env) {
    this.repository = new AccountsRepository(db);
    this.otpSender = createOtpSender(env);
  }
  protected assertTokenConfiguration(): void {
    if (!this.env.JWT_SECRET || this.env.JWT_SECRET.length < 32 || !this.env.AUTH_PEPPER || this.env.AUTH_PEPPER.length < 32) {
      throw new ServiceUnavailableError("JWT_SECRET and AUTH_PEPPER must each be configured with at least 32 characters");
    }
  }

  protected async createSessionInput(userId: string, meta: RequestMeta, now: number): Promise<{
    input: SessionInput;
    refreshToken: string;
  }> {
    const refreshToken = createOpaqueToken();
    return {
      refreshToken,
      input: {
        id: ulid(),
        userId,
        refreshTokenHash: await hashOpaqueToken(refreshToken),
        expiresAt: now + SESSION_TTL,
        createdAt: now,
        ip: meta.ip,
        userAgent: meta.userAgent,
      },
    };
  }

  protected async responseFor(
    user: AccountRow,
    roles: string[],
    refreshToken: string,
    now: number,
    sessionId: string,
  ): Promise<SessionResponse> {
    this.assertTokenConfiguration();
    const access = await signAccessToken(user.id, roles, this.env.JWT_SECRET, now, sessionId);
    return {
      accessToken: access.token,
      refreshToken,
      tokenType: "Bearer",
      expiresIn: access.expiresIn,
      user: {
        id: user.id,
        phone: user.phone,
        displayName: user.display_name,
        roles,
      },
    };
  }

  protected async recordAttempt(
    phone: string,
    meta: RequestMeta,
    action: "otp_request" | "otp_verify",
    dimension: "phone" | "ip",
    limit: number,
    windowMs: number,
    now: number,
  ): Promise<string> {
    const id = await this.repository.recordRateLimitedAttempt({
      phone: dimension === "phone" ? phone : "",
      ip: dimension === "ip" ? meta.ip : "",
      action,
      dimension,
      limit,
      windowMs,
      now,
    });
    if (!id) throw new TooManyRequestsError("Rate limit exceeded; try again later");
    return id;
  }

  protected async deliverOtp(phone: string, code: string): Promise<string | undefined> {
    const senderDebugCode = await this.otpSender.send(phone, code);
    const debugCodeAllowed = this.env.APP_ENV === "dev" || this.env.APP_ENV === "test" ||
      (this.env.APP_ENV === "staging" && this.env.STAGING_OTP_BYPASS === "true");
    return debugCodeAllowed ? senderDebugCode : undefined;
  }

  protected async recordOtpRequestAttempts(phone: string, meta: RequestMeta, now: number): Promise<void> {
    await this.recordAttempt(phone, meta, "otp_request", "ip", 10, FIFTEEN_MINUTES, now);
    await this.recordAttempt(phone, meta, "otp_request", "phone", 3, FIFTEEN_MINUTES, now);
  }

  protected async issueOtp(
    user: AccountRow,
    meta: RequestMeta,
    now: number,
  ): Promise<{ challengeId: string; expiresAt: number; debugCode?: string }> {
    const phone = user.phone;
    if (!phone) throw new BadRequestError("A phone number is required for OTP verification");
    if (!this.otpSender.available) {
      throw new ServiceUnavailableError("Production OTP delivery is not configured");
    }
    await this.recordOtpRequestAttempts(phone, meta, now);
    const challengeId = ulid();
    const expiresAt = now + OTP_TTL_MS;
    const code = generateOtpCode(this.env);
    await this.repository.createVerification({
      id: challengeId,
      userId: user.id,
      phone,
      tokenHash: await hashOpaqueToken(code),
      expiresAt,
      now,
    });
    const debugCode = await this.deliverOtp(phone, code);
    return {
      challengeId,
      expiresAt,
      ...(debugCode ? { debugCode } : {}),
    };
  }
}
