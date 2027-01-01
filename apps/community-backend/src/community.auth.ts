import type { Context, Next } from "hono";
import type { CommunityEnv } from "./community.types";

type AccountView = {
  id: string;
  displayName: string;
  status: string;
  roles: string[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isAccountView(value: unknown): value is AccountView {
  return isRecord(value) &&
    typeof value.id === "string" && value.id.length > 0 &&
    typeof value.displayName === "string" && value.displayName.length > 0 &&
    typeof value.status === "string" &&
    Array.isArray(value.roles) &&
    value.roles.every(role => typeof role === "string" && role.length > 0);
}

export const isAdmin = (roles: string[]) =>
  roles.some(role => role === "admin" || role === "super_admin");

export async function auth(c: Context<CommunityEnv>, next: Next) {
  const token = c.req.header("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return c.json({ message: "تسجيل الدخول مطلوب." }, 401);

  try {
    const response = await c.env.AMAL_AUTH.fetch(new Request("https://amal-auth.internal/api/v1/accounts/me", {
      headers: {
        Authorization: "Bearer " + token,
        Accept: "application/json",
        "X-Request-Id": c.get("requestId"),
      },
    }));
    if (response.status === 401) {
      return c.json({ message: "الجلسة غير صالحة. سجّل الدخول مجدداً." }, 401);
    }
    if (response.status === 403) {
      return c.json({ message: "الحساب غير نشط أو بلا صلاحية." }, 403);
    }
    if (!response.ok) {
      return c.json({ message: "خدمة التحقق من حساب أمال غير متاحة أو أن مسارها غير منشور." }, 503);
    }

    const payload: unknown = await response.json();
    if (!isAccountView(payload) || payload.status !== "active" || !payload.roles.length) {
      return c.json({ message: "الحساب غير نشط أو بلا صلاحية." }, 403);
    }

    c.set("user", {
      id: payload.id,
      displayName: payload.displayName,
      roles: payload.roles,
    });
    await next();
  } catch {
    return c.json({ message: "تعذر التحقق من حساب Amal حالياً." }, 503);
  }
}
