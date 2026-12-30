import { ServiceUnavailableError, UnauthorizedError } from "@amal/errors";
import type { Env } from "../../../types";
import type { VerifiedIdentity } from "./social-auth.types";

export async function verifyFacebookCredential(token: string, env: Env): Promise<VerifiedIdentity> {
  if (!env.FACEBOOK_APP_ID || !env.FACEBOOK_APP_SECRET) {
    throw new ServiceUnavailableError("Facebook sign-in is not configured");
  }
  const appToken = `${env.FACEBOOK_APP_ID}|${env.FACEBOOK_APP_SECRET}`;
  const debugUrl = new URL("https://graph.facebook.com/debug_token");
  debugUrl.searchParams.set("input_token", token);
  debugUrl.searchParams.set("access_token", appToken);
  const debugResponse = await fetch(debugUrl);
  if (!debugResponse.ok) throw new UnauthorizedError("Invalid Facebook credential");
  const debug = await debugResponse.json() as {
    data?: { app_id?: string; user_id?: string; is_valid?: boolean; expires_at?: number };
  };
  const data = debug.data;
  if (!data?.is_valid || data.app_id !== env.FACEBOOK_APP_ID || !data.user_id ||
      (data.expires_at !== undefined && data.expires_at > 0 && data.expires_at * 1000 <= Date.now())) {
    throw new UnauthorizedError("Facebook credential failed verification");
  }

  const meUrl = new URL("https://graph.facebook.com/me");
  meUrl.searchParams.set("fields", "id,name,email");
  meUrl.searchParams.set("access_token", token);
  const meResponse = await fetch(meUrl);
  if (!meResponse.ok) throw new UnauthorizedError("Unable to verify Facebook profile");
  const profile = await meResponse.json() as { id?: string; name?: string; email?: string };
  if (!profile.id || profile.id !== data.user_id) throw new UnauthorizedError("Facebook identity mismatch");
  return {
    provider: "facebook",
    subject: profile.id,
    email: profile.email?.trim().toLowerCase() || null,
    displayName: profile.name?.trim() || "مستخدم أمال",
  };
}
