import type { AuthContext } from "@amal/auth";

export interface Env {
  DB: D1Database;
  APP_ENV: "dev" | "test" | "staging" | "production" | "loadtest";
  JWT_SECRET: string;
  AUTH_PEPPER: string;
  OWNER_BOOTSTRAP_SECRET?: string;
  OWNER_BOOTSTRAP_EMAIL?: string;
  // Explicit development-only bypass. It is honored only when APP_ENV is staging.
  STAGING_OTP_BYPASS?: string;
  MUX_TOKEN_ID?: string;
  MUX_TOKEN_SECRET?: string;
  // Provider activation is denied unless a superseding media decision explicitly enables it.
  MUX_UPLOADS_ENABLED?: string;
  CORS_ALLOWED_ORIGINS?: string;
  PADDLE_WEBHOOK_SECRET?: string;
  PADDLE_API_KEY?: string;
  PADDLE_API_BASE_URL?: string;
  PADDLE_PROFESSIONAL_PRICE_ID?: string;
  PADDLE_PREMIUM_PRICE_ID?: string;
  GOOGLE_CLIENT_ID?: string;
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_WEB_API_KEY?: string;
  FACEBOOK_APP_ID?: string;
  FACEBOOK_APP_SECRET?: string;
  OIDC_ENCRYPTION_KEY?: string;
  OIDC_CALLBACK_URL?: string;
  OIDC_RETURN_URL?: string;
}

export type AppEnv = {
  Bindings: Env;
  Variables: {
    auth: AuthContext;
    validatedInput: unknown;
    requestId: string;
    organization: { id: string; role: "owner" | "admin" | "manager" | "member" | "auditor" };
  };
};
