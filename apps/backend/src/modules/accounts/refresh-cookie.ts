import type { Context } from "hono";
import type { AppEnv } from "../../types";

const REFRESH_COOKIE_NAME = "amal_refresh";
const REFRESH_COOKIE_MAX_AGE = 30 * 24 * 60 * 60;

export function readRefreshCookie(context: Context<AppEnv>): string | null {
  const cookieHeader = context.req.header("Cookie") ?? "";
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0 || part.slice(0, separator).trim() !== REFRESH_COOKIE_NAME) continue;
    const value = part.slice(separator + 1).trim();
    return /^[A-Za-z0-9_-]{32,128}$/.test(value) ? value : null;
  }
  return null;
}

export function setRefreshCookie(context: Context<AppEnv>, token: string): void {
  const crossSite = context.env.APP_ENV === "production" || context.env.APP_ENV === "staging";
  const attributes = [
    `${REFRESH_COOKIE_NAME}=${token}`,
    "HttpOnly",
    "Path=/api/v1/accounts",
    `Max-Age=${REFRESH_COOKIE_MAX_AGE}`,
    "SameSite=Lax",
    ...(crossSite ? ["Secure"] : []),
  ];
  context.header("Set-Cookie", attributes.join("; "), { append: true });
}

export function clearRefreshCookie(context: Context<AppEnv>): void {
  const crossSite = context.env.APP_ENV === "production" || context.env.APP_ENV === "staging";
  context.header("Set-Cookie", [
    `${REFRESH_COOKIE_NAME}=`,
    "HttpOnly",
    "Path=/api/v1/accounts",
    "Max-Age=0",
    "SameSite=Lax",
    ...(crossSite ? ["Secure"] : []),
  ].join("; "), { append: true });
}

export function sessionPayload(context: Context<AppEnv>, session: {
  accessToken: string;
  refreshToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  user: { id: string; phone: string | null; displayName: string; roles: string[] };
}) {
  setRefreshCookie(context, session.refreshToken);
  return {
    accessToken: session.accessToken,
    tokenType: session.tokenType,
    expiresIn: session.expiresIn,
    user: session.user,
  };
}

export function cookieOriginAllowed(context: Context<AppEnv>): boolean {
  const origin = context.req.header("Origin");
  if (!origin) return context.env.APP_ENV === "dev" || context.env.APP_ENV === "test";
  const allowedOrigins = (context.env.CORS_ALLOWED_ORIGINS ?? "").split(",").map(value => value.trim()).filter(Boolean);
  const localDevelopmentOrigin = context.env.APP_ENV === "dev" &&
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  return allowedOrigins.includes(origin) || localDevelopmentOrigin;
}
