import { BadRequestError } from "@amal/errors";
import type { AccountRow } from "../repositories/accounts.repository";

export interface RequestMeta {
  ip: string;
  userAgent: string | null;
}

export interface SessionResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  user: { id: string; phone: string | null; displayName: string; roles: string[] };
}

export function normalizePhone(phone: string): string {
  const value = phone.trim();
  if (value.startsWith("+213")) return value;
  if (value.startsWith("0")) return `+213${value.slice(1)}`;
  throw new BadRequestError("Invalid Algerian phone number");
}

export function accountView(user: AccountRow, roles: string[]) {
  return { id: user.id, phone: user.phone, displayName: user.display_name, status: user.status,
    phoneVerifiedAt: user.phone_verified_at, createdAt: user.created_at, roles };
}
