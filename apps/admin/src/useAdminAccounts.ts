import { useState } from "react";
import { api, isStaleSessionRequest } from "@amal/ui";
import type { AdminUser, DeadLetter, OutboxSummary, AuditLog, PlatformMetrics } from "./types";

type AdminAccountsOptions = {
  setBusy: (busy: boolean) => void;
  setError: (message: string) => void;
  setNotice: (message: string) => void;
  reload: () => Promise<void>;
};

/** Owns account administration and operational audit state/actions. */
export function useAdminAccounts({ setBusy, setError, setNotice, reload }: AdminAccountsOptions) {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [deadLetters, setDeadLetters] = useState<DeadLetter[]>([]);
  const [outboxSummary, setOutboxSummary] = useState<OutboxSummary | null>(null);
  const [auditLog, setAuditLog] = useState<AuditLog[]>([]);
  const [metrics, setMetrics] = useState<PlatformMetrics | null>(null);

  function clearAccountState() {
    setUsers([]);
    setDeadLetters([]);
    setOutboxSummary(null);
    setAuditLog([]);
    setMetrics(null);
  }

  async function setUserStatus(id: string, status: "active" | "suspended") {
    setBusy(true);
    setError("");
    try {
      await api(`/api/v1/admin/users/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
      setNotice(status === "suspended" ? "تم تعليق الحساب." : "تمت إعادة تفعيل الحساب.");
      await reload();
    } catch (error) {
      if (isStaleSessionRequest(error)) return;
      setError(error instanceof Error ? error.message : "تعذر تحديث حالة الحساب");
    } finally {
      setBusy(false);
    }
  }

  async function setUserRoles(id: string, roles: string[]) {
    setBusy(true);
    setError("");
    try {
      await api(`/api/v1/admin/users/${id}/roles`, { method: "PATCH", body: JSON.stringify({ roles }) });
      setNotice("تم تحديث أدوار الحساب.");
      await reload();
    } catch (error) {
      if (isStaleSessionRequest(error)) return;
      setError(error instanceof Error ? error.message : "تعذر تحديث أدوار الحساب");
    } finally {
      setBusy(false);
    }
  }

  async function replayDeadLetter(id: string) {
    setBusy(true);
    setError("");
    try {
      await api(`/api/v1/admin/outbox/dead-letters/${id}/replay`, { method: "POST" });
      setNotice("أُعيد الحدث إلى قائمة المعالجة.");
      await reload();
    } catch (error) {
      if (isStaleSessionRequest(error)) return;
      setError(error instanceof Error ? error.message : "تعذرت إعادة الحدث");
    } finally {
      setBusy(false);
    }
  }

  return {
    users, setUsers, deadLetters, setDeadLetters, outboxSummary, setOutboxSummary,
    auditLog, setAuditLog, metrics, setMetrics, clearAccountState,
    setUserStatus, setUserRoles, replayDeadLetter,
  };
}
