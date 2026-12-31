import { useEffect, useRef, useState } from "react";
import {
  api,
  isStaleSessionRequest,
  logout,
  restoreSession,
  type AmalSession,
} from "@amal/ui";
import type {
  Notification,
  Case,
  AdminUser,
  DeadLetter,
  OutboxSummary,
  AuditLog,
  PlatformMetrics,
} from "./types";
import { useAdminNotifications } from "./useAdminNotifications";
import { useAdminCatalog } from "./useAdminCatalog";
import { useAdminModeration } from "./useAdminModeration";
import { useAdminArtisanManagement } from "./useAdminArtisanManagement";
import { useAdminContentModeration } from "./useAdminContentModeration";
import { useAdminAccounts } from "./useAdminAccounts";
import { useAdminAdvertising } from "./useAdminAdvertising";

/** Owns admin dashboard state and composes focused domain hooks. */
export function useAdminDashboard() {
  const [view, setView] = useState<"overview" | "moderation" | "people" | "catalog" | "ops">("overview");
  const loadRequestRef = useRef(0);
  const mountedRef = useRef(false);
  const [session, setSession] = useState<AmalSession | null>(null);
  const [error, setError] = useState("");
  const [partialErrors, setPartialErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const go = (next: typeof view) => {
    setView(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const vc = (section: typeof view) => (view === section ? "" : " app-view-hidden");

  const catalog = useAdminCatalog({ setBusy, setError, setNotice, reload: load });
  const moderation = useAdminModeration({ setBusy, setError, setNotice, reload: load });
  const artisans = useAdminArtisanManagement({ setBusy, setError, setNotice, reload: load });
  const contentModeration = useAdminContentModeration({ setBusy, setError, setNotice, reload: load });
  const accounts = useAdminAccounts({ setBusy, setError, setNotice, reload: load });
  const advertising = useAdminAdvertising({ setBusy, setError, setNotice, reload: load });
  const adminNotifications = useAdminNotifications({ setError });

  const {
    setUsers,
    setDeadLetters,
    setOutboxSummary,
    setAuditLog,
    setMetrics,
  } = accounts;

  useEffect(() => {
    let active = true;
    mountedRef.current = true;
    void restoreSession()
      .then(async (restored) => {
        if (!active || !restored) return;

        if (restored.user.roles.some((role) => role === "admin" || role === "super_admin")) {
          setSession(restored);
          if (active) void load();
        } else {
          if (active) await logout();
        }
      })
      .catch((cause: unknown) => {
        if (!active || isStaleSessionRequest(cause)) return;
        setError(cause instanceof Error ? cause.message : "تعذر استعادة جلسة الإدارة. أعد المحاولة.");
      });
    return () => {
      active = false;
      mountedRef.current = false;
      loadRequestRef.current += 1;
    };
  }, []);

  async function load() {
    if (!mountedRef.current) return;
    const requestId = ++loadRequestRef.current;
    const isCurrent = () => mountedRef.current && requestId === loadRequestRef.current;

    setBusy(true);
    setError("");
    setPartialErrors([]);

    try {
      const [moderationResult, notificationResult] = await Promise.all([
        api<{ cases: Case[] }>("/api/v1/admin/moderation"),
        api<{ notifications: Notification[] }>("/api/v1/notifications"),
      ]);

      if (!isCurrent()) return;

      moderation.setCases(moderationResult.cases ?? []);
      adminNotifications.setNotifications(notificationResult.notifications ?? []);

      await artisans.loadAdminArtisans(
        isCurrent,
        (label) => setPartialErrors((current) => [...current, label]),
      );
      if (
        !await contentModeration.loadContentModeration(
          isCurrent,
          (label) => setPartialErrors((current) => [...current, label]),
        )
      ) return;
      if (
        !await advertising.loadAdminCampaigns(
          isCurrent,
          (label) => setPartialErrors((current) => [...current, label]),
        )
      ) return;
      if (!isCurrent()) return;

      try {
        const result = await api<{ users: AdminUser[] }>("/api/v1/admin/users");
        if (!isCurrent()) return;
        setUsers(result?.users ?? []);
      } catch (cause) {
        if (isStaleSessionRequest(cause)) return;
        if (isCurrent()) {
          setUsers([]);
          setPartialErrors((current) => [...current, "قائمة الحسابات"]);
        }
      }
      if (!isCurrent()) return;

      try {
        const [result, summary] = await Promise.all([
          api<{ items: DeadLetter[] }>("/api/v1/admin/outbox/dead-letters"),
          api<OutboxSummary>("/api/v1/admin/outbox/summary"),
        ]);
        if (!isCurrent()) return;
        setDeadLetters(result?.items ?? []);
        setOutboxSummary(summary?.counts ? summary : null);
      } catch (cause) {
        if (isStaleSessionRequest(cause)) return;
        if (isCurrent()) {
          setDeadLetters([]);
          setOutboxSummary(null);
          setPartialErrors((current) => [...current, "أحداث Outbox"]);
        }
      }
      if (!isCurrent()) return;

      await catalog.loadCatalog(
        isCurrent,
        (label) => setPartialErrors((current) => [...current, label]),
      );
      if (!isCurrent()) return;

      try {
        const result = await api<{ items: AuditLog[] }>("/api/v1/admin/audit");
        if (!isCurrent()) return;
        setAuditLog(result?.items ?? []);
      } catch (cause) {
        if (isStaleSessionRequest(cause)) return;
        if (isCurrent()) {
          setAuditLog([]);
          setPartialErrors((current) => [...current, "سجل الإدارة"]);
        }
      }
      if (!isCurrent()) return;

      try {
        const result = await api<PlatformMetrics>("/api/v1/admin/metrics");
        if (!isCurrent()) return;
        setMetrics(
          result?.users && result?.campaigns && result?.reels && result?.moderation && result?.outbox
            ? result
            : null,
        );
      } catch (cause) {
        if (isStaleSessionRequest(cause)) return;
        if (isCurrent()) {
          setMetrics(null);
          setPartialErrors((current) => [...current, "مؤشرات المنصة"]);
        }
      }
    } catch (cause) {
      if (isStaleSessionRequest(cause)) return;
      if (isCurrent()) {
        setError(cause instanceof Error ? cause.message : "تعذر تحميل بيانات الإدارة");
      }
    } finally {
      if (isCurrent()) setBusy(false);
    }
  }

  async function signOut() {
    if (!mountedRef.current) return;
    loadRequestRef.current += 1;
    setBusy(false);
    setPartialErrors([]);
    moderation.clearModerationState();
    adminNotifications.clearNotifications();
    artisans.clearArtisanState();
    contentModeration.clearContentModerationState();
    advertising.clearAdvertisingState();
    accounts.clearAccountState();
    catalog.clearCatalogState();
    setError("");
    setNotice("");

    await logout();
    if (!mountedRef.current) return;
    setSession(null);
  }

  return {
    ...catalog,
    ...moderation,
    ...artisans,
    ...contentModeration,
    ...accounts,
    ...advertising,
    view,
    notifications: adminNotifications.notifications,
    session,
    error,
    partialErrors,
    busy,
    notice,
    loadRequestRef,
    load,
    signOut,
    markNotificationRead: adminNotifications.markNotificationRead,
    go,
    vc,
  };
}

export type AdminDashboardState = ReturnType<typeof useAdminDashboard>;
