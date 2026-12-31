import { useEffect, useRef, useState } from "react";
import { api, runAction } from "@amal/ui";
import type { AdminUser, DeadLetter, OutboxSummary, AuditLog, PlatformMetrics } from "./types";

type AdminAccountsOptions = {
  setBusy: (busy: boolean) => void;
  setError: (message: string) => void;
  setNotice: (message: string) => void;
  reload: () => Promise<void>;
};

/** Owns account administration and operational audit state/actions. */
export function useAdminAccounts({ setBusy, setError, setNotice, reload }: AdminAccountsOptions) {
  const mountedRef = useRef(false);
  const generationRef = useRef(0);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [deadLetters, setDeadLetters] = useState<DeadLetter[]>([]);
  const [outboxSummary, setOutboxSummary] = useState<OutboxSummary | null>(null);
  const [auditLog, setAuditLog] = useState<AuditLog[]>([]);
  const [metrics, setMetrics] = useState<PlatformMetrics | null>(null);

  function clearAccountState() {
    generationRef.current += 1;
    setUsers([]);
    setDeadLetters([]);
    setOutboxSummary(null);
    setAuditLog([]);
    setMetrics(null);
  }

  async function performMutation(
    action: () => Promise<unknown>,
    successMessage: string,
    fallbackError: string,
  ) {
    const generation = generationRef.current;
    await runAction(action, {
      fallbackError,
      setBusy,
      setError,
      shouldUpdate: () => mountedRef.current && generation === generationRef.current,
      onSuccess: async () => {
        setNotice(successMessage);
        await reload();
      },
    });
  }

  async function setUserStatus(id: string, status: "active" | "suspended") {
    if (!mountedRef.current) return;
    await performMutation(
      () => api(`/api/v1/admin/users/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }),
      status === "suspended" ? "تم تعليق الحساب." : "تمت إعادة تفعيل الحساب.",
      "تعذر تحديث حالة الحساب",
    );
  }

  async function setUserRoles(id: string, roles: string[]) {
    if (!mountedRef.current) return;
    await performMutation(
      () => api(`/api/v1/admin/users/${id}/roles`, { method: "PATCH", body: JSON.stringify({ roles }) }),
      "تم تحديث أدوار الحساب.",
      "تعذر تحديث أدوار الحساب",
    );
  }

  async function replayDeadLetter(id: string) {
    if (!mountedRef.current) return;
    await performMutation(
      () => api(`/api/v1/admin/outbox/dead-letters/${id}/replay`, { method: "POST" }),
      "أُعيد الحدث إلى قائمة المعالجة.",
      "تعذرت إعادة الحدث",
    );
  }

  return {
    users, setUsers, deadLetters, setDeadLetters, outboxSummary, setOutboxSummary,
    auditLog, setAuditLog, metrics, setMetrics, clearAccountState,
    setUserStatus, setUserRoles, replayDeadLetter,
  };
}
