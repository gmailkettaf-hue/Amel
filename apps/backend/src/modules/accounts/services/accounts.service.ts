import { ulid } from "ulid";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
  ServiceUnavailableError,
  TooManyRequestsError,
  UnauthorizedError,
} from "@amal/errors";
import type { Env } from "../../../types";
import type {
  LoginInput,
  RegisterInput,
  RequestOtpInput,
  VerifyOtpInput,
} from "@amal/schemas";
import {
  constantTimeEqual,
  createOpaqueToken,
  hashOpaqueToken,
  hashPassword,
  passwordNeedsRehash,
  signAccessToken,
  verifyPassword,
} from "./crypto";
import { createOtpSender, generateOtpCode, OTP_TTL_MS } from "./otp";
import { AccountsRepository, type AccountRow, type SessionInput } from "../repositories/accounts.repository";

const FIFTEEN_MINUTES = 15 * 60 * 1000;
const THIRTY_MINUTES = 30 * 60 * 1000;
const SESSION_TTL = 30 * 24 * 60 * 60 * 1000;

export interface RequestMeta {
  ip: string;
  userAgent: string | null;
}

export interface SessionResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  user: {
    id: string;
    phone: string | null;
    displayName: string;
    roles: string[];
  };
}

function normalizePhone(phone: string): string {
  const value = phone.trim();
  if (value.startsWith("+213")) return value;
  if (value.startsWith("0")) return `+213${value.slice(1)}`;
  throw new BadRequestError("Invalid Algerian phone number");
}

function accountView(user: AccountRow, roles: string[]) {
  return {
    id: user.id,
    phone: user.phone,
    displayName: user.display_name,
    status: user.status,
    phoneVerifiedAt: user.phone_verified_at,
    createdAt: user.created_at,
    roles,
  };
}

export class AccountsService {
  private readonly repository: AccountsRepository;
  private readonly otpSender;

  constructor(db: D1Database, private readonly env: Env) {
    this.repository = new AccountsRepository(db);
    this.otpSender = createOtpSender(env);
  }

  private assertTokenConfiguration(): void {
    if (!this.env.JWT_SECRET || this.env.JWT_SECRET.length < 32 || !this.env.AUTH_PEPPER || this.env.AUTH_PEPPER.length < 32) {
      throw new ServiceUnavailableError("JWT_SECRET and AUTH_PEPPER must each be configured with at least 32 characters");
    }
  }

  private async createSessionInput(userId: string, meta: RequestMeta, now: number): Promise<{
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

  private async responseFor(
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

  private async recordAttempt(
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

  private async deliverOtp(phone: string, code: string): Promise<string | undefined> {
    const senderDebugCode = await this.otpSender.send(phone, code);
    const debugCodeAllowed = this.env.APP_ENV === "dev" || this.env.APP_ENV === "test" ||
      (this.env.APP_ENV === "staging" && this.env.STAGING_OTP_BYPASS === "true");
    return debugCodeAllowed ? senderDebugCode : undefined;
  }

  private async recordOtpRequestAttempts(phone: string, meta: RequestMeta, now: number): Promise<void> {
    await this.recordAttempt(phone, meta, "otp_request", "ip", 10, FIFTEEN_MINUTES, now);
    await this.recordAttempt(phone, meta, "otp_request", "phone", 3, FIFTEEN_MINUTES, now);
  }

  private async issueOtp(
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

  async register(input: RegisterInput, meta: RequestMeta) {
    if (!this.otpSender.available) {
      throw new ServiceUnavailableError("Production OTP delivery is not configured");
    }
    this.assertTokenConfiguration();
    const phone = normalizePhone(input.phone);
    if (await this.repository.findUserByPhone(phone)) {
      throw new ConflictError("An account with this phone number already exists");
    }

    const now = Date.now();
    await this.recordOtpRequestAttempts(phone, meta, now);
    const userId = ulid();
    const challengeId = ulid();
    const code = generateOtpCode(this.env);
    const passwordHash = await hashPassword(input.password, this.env.AUTH_PEPPER);
    const expiresAt = now + OTP_TTL_MS;

    try {
      await this.repository.createAccount({
        id: userId,
        phone,
        displayName: input.displayName,
        passwordHash,
        roles: input.roles,
        verification: {
          id: challengeId,
          tokenHash: await hashOpaqueToken(code),
          expiresAt,
        },
        now,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/UNIQUE constraint failed: users\.phone/i.test(message)) {
        throw new ConflictError("An account with this phone number already exists");
      }
      throw error;
    }

    const debugCode = await this.deliverOtp(phone, code);
    return {
      challengeId,
      expiresAt,
      ...(debugCode ? { debugCode } : {}),
    };
  }

  async requestOtp(input: RequestOtpInput, meta: RequestMeta) {
    if (!this.otpSender.available) {
      throw new ServiceUnavailableError("Production OTP delivery is not configured");
    }
    const phone = normalizePhone(input.phone);
    const user = await this.repository.findUserByPhone(phone);
    if (!user) throw new NotFoundError("Account not found");
    if (user.status !== "pending_verification") {
      throw new ConflictError("This phone number is already verified");
    }
    const challenge = await this.issueOtp(user, meta, Date.now());
    return challenge;
  }

  async verifyOtp(input: VerifyOtpInput, meta: RequestMeta): Promise<SessionResponse> {
    if (!this.otpSender.available) {
      throw new ServiceUnavailableError("Production OTP delivery is not configured");
    }
    this.assertTokenConfiguration();
    const now = Date.now();
    const verification = await this.repository.getVerification(input.challengeId);
    const attemptId = await this.recordAttempt(
      verification?.phone ?? "",
      meta,
      "otp_verify",
      verification ? "phone" : "ip",
      5,
      FIFTEEN_MINUTES,
      now,
    );
    if (!verification || verification.consumed_at !== null || verification.expires_at <= now ||
        (verification.locked_until !== null && verification.locked_until > now)) {
      throw new UnauthorizedError("Invalid or expired verification code");
    }

    const suppliedHash = await hashOpaqueToken(input.code);
    if (!constantTimeEqual(new TextEncoder().encode(suppliedHash), new TextEncoder().encode(verification.token_hash))) {
      await this.repository.incrementVerificationAttempts(verification.id, now);
      throw new UnauthorizedError("Invalid or expired verification code");
    }

    const user = await this.repository.getUserById(verification.user_id);
    if (!user || user.status !== "pending_verification") {
      throw new UnauthorizedError("Invalid or expired verification code");
    }
    const roles = await this.repository.getRoles(user.id);
    const session = await this.createSessionInput(user.id, meta, now);
    const verified = await this.repository.verifyAndCreateSession({
      userId: user.id,
      verificationId: verification.id,
      session: session.input,
      now,
    });
    if (!verified) throw new UnauthorizedError("Verification challenge has already been used");
    await this.repository.markAttemptSuccessful(attemptId);
    const activeUser = { ...user, status: "active" as const, phone_verified_at: now };
    return this.responseFor(activeUser, roles, session.refreshToken, now, session.input.id);
  }

  async login(input: LoginInput, meta: RequestMeta): Promise<SessionResponse> {
    this.assertTokenConfiguration();
    const emailUser = "email" in input ? await this.repository.findUserByEmail(input.email) : null;
    // Attempts are keyed by phone when the account is known, so both identifiers share one lockout.
    const phone = "email" in input ? emailUser?.phone ?? input.email : normalizePhone(input.phone);
    const now = Date.now();
    const attemptId = await this.repository.recordLoginAttempt({
      phone,
      ip: meta.ip,
      ipLimit: 10,
      ipWindowMs: FIFTEEN_MINUTES,
      accountFailureLimit: 5,
      accountWindowMs: THIRTY_MINUTES,
      now,
    });
    if (!attemptId) throw new TooManyRequestsError("Account or IP rate limit exceeded; try again later");

    const user = "email" in input ? emailUser : await this.repository.findUserByPhone(phone);
    const credential = user ? await this.repository.getCredential(user.id) : null;
    if (!user || !credential || user.status !== "active" ||
        !(await verifyPassword(input.password, credential.password_hash, this.env.AUTH_PEPPER))) {
      throw new UnauthorizedError("Invalid login identifier or password");
    }
    if (passwordNeedsRehash(credential.password_hash)) {
      await this.repository.updatePasswordHash(user.id, await hashPassword(input.password, this.env.AUTH_PEPPER), now);
    }

    const roles = await this.repository.getRoles(user.id);
    const session = await this.createSessionInput(user.id, meta, now);
    await this.repository.createSession(session.input);
    await this.repository.markAttemptSuccessful(attemptId);
    return this.responseFor(user, roles, session.refreshToken, now, session.input.id);
  }

  async refresh(refreshToken: string, meta: RequestMeta): Promise<SessionResponse> {
    this.assertTokenConfiguration();
    const now = Date.now();
    const hash = await hashOpaqueToken(refreshToken);
    const oldSession = await this.repository.getSessionByHash(hash, now);
    if (!oldSession) throw new UnauthorizedError("Invalid or expired refresh token");

    const account = await this.repository.getAccount(oldSession.user_id);
    if (!account || account.user.status !== "active") {
      throw new UnauthorizedError("Invalid or expired refresh token");
    }

    const nextSession = await this.createSessionInput(account.user.id, meta, now);
    const rotated = await this.repository.rotateSession(oldSession, nextSession.input);
    if (!rotated) throw new UnauthorizedError("Refresh token has already been used");
    return this.responseFor(account.user, account.roles, nextSession.refreshToken, now, nextSession.input.id);
  }

  async logout(refreshToken: string): Promise<void> {
    await this.repository.deleteSessionByHash(await hashOpaqueToken(refreshToken));
  }

  async me(userId: string) {
    const account = await this.repository.getAccount(userId);
    if (!account) throw new NotFoundError("Account not found");
    return accountView(account.user, account.roles);
  }

  async blockUser(blockerUserId: string, blockedUserId: string, reason?: string): Promise<void> {
    if (blockerUserId === blockedUserId) throw new BadRequestError("You cannot block your own account");
    const [blocker, blocked] = await Promise.all([
      this.repository.getUserById(blockerUserId),
      this.repository.getUserById(blockedUserId),
    ]);
    if (!blocker || !blocked) throw new NotFoundError("Account not found");
    try {
      await this.repository.blockUser(blockerUserId, blockedUserId, reason);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/UNIQUE constraint failed: user_blocks/i.test(message)) {
        throw new ConflictError("This account is already blocked");
      }
      throw error;
    }
  }

  unblockUser(blockerUserId: string, blockedUserId: string): Promise<boolean> {
    return this.repository.unblockUser(blockerUserId, blockedUserId);
  }

  hasUserBlock(blockerUserId: string, blockedUserId: string): Promise<boolean> {
    return this.repository.hasUserBlock(blockerUserId, blockedUserId);
  }

  runMaintenance(now?: number): Promise<void> {
    return this.repository.runMaintenance(now);
  }
}
