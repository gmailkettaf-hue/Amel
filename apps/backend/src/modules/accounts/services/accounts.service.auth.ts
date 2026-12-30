import { ulid } from "ulid";
import { BadRequestError, ConflictError, NotFoundError, TooManyRequestsError, UnauthorizedError, ServiceUnavailableError } from "@amal/errors";
import type { LoginInput, RegisterInput, RequestOtpInput, VerifyOtpInput } from "@amal/schemas";
import { constantTimeEqual, hashOpaqueToken, hashPassword, passwordNeedsRehash, verifyPassword } from "./crypto";
import { generateOtpCode, OTP_TTL_MS } from "./otp";
import type { AccountRow } from "../repositories/accounts.repository";
import type { RequestMeta, SessionResponse } from "./accounts.service.types";
import { normalizePhone } from "./accounts.service.types";
import { AccountsServiceBase } from "./accounts.service.base";

const FIFTEEN_MINUTES = 15 * 60 * 1000;
const THIRTY_MINUTES = 30 * 60 * 1000;

export class AccountsServiceAuth extends AccountsServiceBase {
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
}
