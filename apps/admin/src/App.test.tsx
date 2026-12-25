import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api, logout, restoreSession, type AmalSession } from "@amal/ui";
import App from "./App";

vi.mock("@amal/ui", () => ({ api: vi.fn(), logout: vi.fn(), restoreSession: vi.fn(), SocialAuthButtons: () => null, isStaleSessionRequest: vi.fn(() => false) }));

const session: AmalSession = {
  accessToken: "access", refreshToken: "refresh", tokenType: "Bearer", expiresIn: 900,
  user: { id: "admin-1", phone: "0550000000", displayName: "مشرف", roles: ["admin"] },
};
const cases = [
  { id: "c1", target_type: "artisan", target_id: "a-1", reporter_id: "u-1", reason: "مخالفة شروط", created_at: 1700000000000, updated_at: 1700000000000, status: "pending" as const },
  { id: "c2", target_type: "customer", target_id: "u-2", reporter_id: "u-3", reason: "بلاغ قديم", created_at: 1700000000000, updated_at: 1700000000000, status: "reviewing" as const },
  { id: "c3", target_type: "artisan", target_id: "a-3", reporter_id: "u-4", reason: "تم الحل", created_at: 1700000000000, updated_at: 1700000000000, status: "resolved" as const },
  { id: "c4", target_type: "customer", target_id: "u-5", reporter_id: "u-6", reason: "بلاغ مرفوض", created_at: 1700000000000, updated_at: 1700000000000, status: "dismissed" as const },
];
const metrics = { users: { total: 0, active: 0, suspended: 0 }, campaigns: { total: 0, approved: 0, pending: 0 }, reels: { total: 0, published: 0, pending: 0 }, moderation: { total: 0, pending: 0 }, outbox: { pending: 0, failed: 0, deadLetters: 0 } };
const notifications = [
  { id: "n1", type: "report", title: "بلاغ جديد", body: "يرجى المراجعة", read_at: null, created_at: 1700000000000 },
  { id: "n2", type: "report", title: "تنبيه قديم", body: "تمت القراءة", read_at: 1700000000000, created_at: 1700000000000 },
];
function mockDashboard() {
  vi.mocked(api).mockImplementation(async (path) => {
    if (String(path).includes("/admin/moderation")) return { cases } as never;
    if (String(path).includes("/notifications")) return { notifications } as never;
    if (String(path).includes("/admin/metrics")) return metrics as never;
    return {} as never;
  });
}
beforeEach(() => {
  vi.mocked(restoreSession).mockResolvedValue(null);
  vi.mocked(api).mockResolvedValue({ cases: [], notifications: [] } as never);
});
afterEach(() => cleanup());

describe("admin DOM workflows", () => {
  
});
