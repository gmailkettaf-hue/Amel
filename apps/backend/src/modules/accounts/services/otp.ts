import { ServiceUnavailableError } from "@amal/errors";
import type { Env } from "../../../types";

export const DEVELOPMENT_OTP_CODE = "000000";
export const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_CODE_SPACE = 1_000_000;
const UINT32_RANGE = 0x1_0000_0000;

export interface OtpSender {
  readonly available: boolean;
  send(phone: string, code: string): Promise<string | undefined>;
}

class DevelopmentOtpSender implements OtpSender {
  readonly available = true;

  async send(_phone: string, code: string): Promise<string> {
    return code;
  }
}

class UnconfiguredOtpSender implements OtpSender {
  readonly available = false;

  async send(_phone: string, _code: string): Promise<undefined> {
    throw new ServiceUnavailableError("A production OTP provider must be configured before release");
  }
}

export function generateOtpCode(env: Pick<Env, "APP_ENV">): string {
  if (env.APP_ENV === "dev" || env.APP_ENV === "test") return DEVELOPMENT_OTP_CODE;

  const acceptanceLimit = UINT32_RANGE - (UINT32_RANGE % OTP_CODE_SPACE);
  const sample = new Uint32Array(1);
  let value: number;
  do {
    crypto.getRandomValues(sample);
    value = sample[0]!;
  } while (value >= acceptanceLimit);

  return String(value % OTP_CODE_SPACE).padStart(6, "0");
}

export function createOtpSender(
  env: Pick<Env, "APP_ENV" | "STAGING_OTP_BYPASS">,
): OtpSender {
  const localDevelopment = env.APP_ENV === "dev" || env.APP_ENV === "test";
  const explicitStagingBypass = env.APP_ENV === "staging" && env.STAGING_OTP_BYPASS === "true";
  return localDevelopment || explicitStagingBypass
    ? new DevelopmentOtpSender()
    : new UnconfiguredOtpSender();
}
