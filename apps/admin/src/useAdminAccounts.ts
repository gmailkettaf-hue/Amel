import { useEffect, useRef, useState } from "react";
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

  async function setUserStatus(id: string, status: "active" | "suspended") {
    if (!mountedRef.current || generation !== generationRef.current) return;
    const generation = generationRef.current;
    setBusy(true);
    setError("");
    try {
      await api(`/api/v1/admin/users/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
      if (!mountedRef.current) return;
      setNotice(status === "suspended" ? "تم تعليق الحساب." : "تمت إعادة تفعيل الحساب.");
      await reload();
    } catch (error) {
      if (!mountedRef.current || generation !== generationRef.current || isStaleSessionRequest(error)) return;
      setError(error instanceof Error ? error.message : "تعذر تحديث حالة الحساب");
    } finally {
      if (mountedRef.current && generation === generationRef.current) setBusy(false);
    }
  }

  async function setUserRoles(id: string, roles: string[]) {
    if (!mountedRef.current || generation !== generationRef.current) return;
    const generation = generationRef.current;
    setBusy(true);
    setError("");
    try {
      await api(`/api/v1/admin/users/${id}/roles`, { method: "PATCH", body: JSON.stringify({ roles }) });
      if (!mountedRef.current) return;
      setNotice("تم تحديث أدوار الحساب.");
      await reload();
    } catch (error) {
      if (!mountedRef.current || generation !== generationRef.current || isStaleSessionRequest(error)) return;
      setError(error instanceof Error ? error.message : "تعذر تحديث أدوار الحساب");
    } finally {
      if (mountedRef.current && generation === generationRef.current) setBusy(false);
    }
  }

  async function replayDeadLetter(id: string) {
    if (!mountedRef.current || generation !== generationRef.current) return;
    const generation = generationRef.current;
    setBusy(true);
    setError("");
    try {
      await api(`/api/v1/admin/outbox/dead-letters/${id}/replay`, { method: "POST" });
      if (!mountedRef.current) return;
      setNotice("أُعيد الحدث إلى قائمة المعالجة.");
      await reload();
    } catch (error) {
      if (!mountedRef.current || generation !== generationRef.current || isStaleSessionRequest(error)) return;
      setError(error instanceof Error ? error.message : "تعذرت إعادة الحدث");
    } finally {
      if (mountedRef.current && generation === generationRef.current) setBusy(false);
    }
  }

  return {
    users, setUsers, deadLetters, setDeadLetters, outboxSummary, setOutboxSummary,
    auditLog, setAuditLog, metrics, setMetrics, clearAccountState,
    setUserStatus, setUserRoles, replayDeadLetter,
  };
}
