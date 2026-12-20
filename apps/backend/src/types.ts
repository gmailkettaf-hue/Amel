export interface Env {
  DB: D1Database;
  APP_ENV: "dev" | "staging" | "production";
  CORS_ALLOWED_ORIGINS?: string;
}
