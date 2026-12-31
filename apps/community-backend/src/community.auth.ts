import type { Context, Next } from "hono";
import type { CommunityEnv } from "./community.types";

type AccountView = { id: string; displayName: string; status: string; roles: string[] };
function isAccountView(value: unknown): value is AccountView {
 if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
 const account = value as Record<string, unknown>;
 return typeof account.id === "string" && account.id.length > 0 &&
  typeof account.displayName === "string" && account.displayName.length > 0 &&
  typeof account.status === "string" &&
  Array.isArray(account.roles) &&
  account.roles.every(role => typeof role === "string" && role.length > 0);
}
export const isAdmin = (roles: string[]) => roles.some(role => role === "admin" || role === "super_admin");
export async function auth(c: Context<CommunityEnv>, next: Next) {
 const token = c.req.header("Authorization")?.replace(/^Bearer\s+/i, "");
 if (!token) return c.json({ message: "تسجيل الدخول مطلوب." }, 401);
 try {
  const response = await fetch(c.env.AMAL_AUTH_ORIGIN + "/api/v1/accounts/me", { headers: { Authorization: "Bearer " + token, Accept: "application/json", "X-Request-Id": c.get("requestId") } });
  if (!response.ok) return c.json({ message: "الجلسة غير صالحة. سجّل الدخول مجدداً." }, 401);
  const payload: unknown = await response.json();
  if (!isAccountView(payload) || payload.status !== "active" || !payload.roles.length) return c.json({ message: "الحساب غير نشط أو بلا صلاحية." }, 403);
  c.set("user", { id: payload.id, displayName: payload.displayName, roles: payload.roles });
  await next();
 } catch {
  return c.json({ message: "تعذر التحقق من حساب Amal حالياً." }, 503);
 }
}
