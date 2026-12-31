import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { runAction } from "./run-action";

export type SupportCase = {
  id: string;
  subject: string;
  status: "open" | "pending_customer" | "pending_support" | "resolved" | "closed";
  latest_message?: string | null;
  created_at: number;
  updated_at: number;
};
export type SupportMessage = { id: string; case_id: string; sender_id: string; body: string; created_at: number };
type SupportCenterRequest = <T>(path: string, init?: RequestInit) => Promise<T>;

export function useSupportCenter(request: SupportCenterRequest, admin = false) {
  const [cases, setCases] = useState<SupportCase[]>([]);
  const [activeId, setActiveId] = useState("");
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [reply, setReply] = useState("");
  const [status, setStatus] = useState<SupportCase["status"]>("pending_support");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [noticeHistory, setNoticeHistory] = useState<Array<{ from_status: string; to_status: string; created_at: number }>>([]);
  const mountedRef = useRef(false);
  const scopeVersionRef = useRef(0);
  const casesRequestRef = useRef(0);
  const messagesRequestRef = useRef(0);
  const historyRequestRef = useRef(0);
  const base = admin ? "/api/v1/admin/support/cases" : "/api/v1/support/cases";

  const loadCases = useCallback(async () => {
    if (!mountedRef.current) return;
    const requestId = ++casesRequestRef.current;
    setLoading(true);
    setError("");
    try {
      const result = await request<{ cases: SupportCase[] }>(base);
      if (!mountedRef.current || requestId !== casesRequestRef.current) return;
      setCases(result.cases ?? []);
    } catch (cause) {
      if (mountedRef.current && requestId === casesRequestRef.current) {
        setError(cause instanceof Error ? cause.message : "تعذر تحميل طلبات الدعم");
      }
    } finally {
      if (mountedRef.current && requestId === casesRequestRef.current) setLoading(false);
    }
  }, [base, request]);

  async function openCase(id: string) {
    if (!mountedRef.current) return;
    const requestId = ++messagesRequestRef.current;
    historyRequestRef.current += 1;
    setActiveId(id);
    setBusy(false);
    setMessages([]);
    setNoticeHistory([]);
    setStatus(cases.find(item => item.id === id)?.status ?? "pending_support");
    setError("");
    try {
      const result = await request<{ messages: SupportMessage[] }>(base + "/" + id + "/messages");
      if (!mountedRef.current || requestId !== messagesRequestRef.current) return;
      setMessages(result.messages ?? []);
      const selected = cases.find(item => item.id === id);
      if (selected) setStatus(selected.status);
    } catch (cause) {
      if (mountedRef.current && requestId === messagesRequestRef.current) {
        setError(cause instanceof Error ? cause.message : "تعذر تحميل المحادثة");
      }
    }
  }

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      casesRequestRef.current += 1;
      messagesRequestRef.current += 1;
      historyRequestRef.current += 1;
    };
  }, []);

  useEffect(() => {
    scopeVersionRef.current += 1;
    casesRequestRef.current += 1;
    messagesRequestRef.current += 1;
    historyRequestRef.current += 1;
    setCases([]);
    setActiveId("");
    setMessages([]);
    setNoticeHistory([]);
    setSubject("");
    setBody("");
    setReply("");
    setStatus("pending_support");
    setError("");
    setLoading(false);
    setBusy(false);
  }, [base, request]);

  useEffect(() => { void loadCases(); }, [loadCases]);

  async function createCase(event: FormEvent) {
    event.preventDefault();
    const scopeVersion = scopeVersionRef.current;
    const isCurrent = () => mountedRef.current && scopeVersion === scopeVersionRef.current;
    await runAction(() => request<{ id: string }>(base, {
      method: "POST",
      body: JSON.stringify({ subject: subject.trim(), body: body.trim() }),
    }), {
      fallbackError: "تعذر إرسال طلب الدعم",
      setBusy,
      setError,
      shouldUpdate: isCurrent,
      onSuccess: async result => {
        setSubject("");
        setBody("");
        await loadCases();
        if (isCurrent()) await openCase(result.id);
      },
    });
  }

  async function sendReply(event: FormEvent) {
    event.preventDefault();
    if (!mountedRef.current || !activeId || !reply.trim()) return;
    const caseId = activeId;
    const scopeVersion = scopeVersionRef.current;
    const isCurrent = () => mountedRef.current && scopeVersion === scopeVersionRef.current && activeId === caseId;
    await runAction(() => request(base + "/" + caseId + "/messages", {
      method: "POST",
      body: JSON.stringify({ body: reply.trim() }),
    }), {
      fallbackError: "تعذر إرسال الرد",
      setBusy,
      setError,
      shouldUpdate: isCurrent,
      onSuccess: async () => {
        setReply("");
        await openCase(caseId);
        if (isCurrent()) await loadCases();
      },
    });
  }

  async function updateStatus(next: SupportCase["status"]) {
    if (!mountedRef.current || !activeId) return;
    const caseId = activeId;
    const scopeVersion = scopeVersionRef.current;
    const isCurrent = () => mountedRef.current && scopeVersion === scopeVersionRef.current && activeId === caseId;
    await runAction(() => request(base + "/" + caseId + "/status", {
      method: "PATCH",
      body: JSON.stringify({ status: next }),
    }), {
      fallbackError: "تعذر تحديث الحالة",
      setBusy,
      setError,
      shouldUpdate: isCurrent,
      onSuccess: async () => {
        setStatus(next);
        await loadCases();
      },
    });
  }

  async function loadStatusHistory() {
    const caseId = activeId;
    if (!mountedRef.current || !caseId) return;
    const requestId = ++historyRequestRef.current;
    try {
      const result = await request<{ history: Array<{ from_status: string; to_status: string; created_at: number }> }>(
        base + "/" + caseId + "/status-history",
      );
      if (mountedRef.current && requestId === historyRequestRef.current && activeId === caseId) {
        setNoticeHistory(result.history ?? []);
      }
    } catch (cause) {
      if (mountedRef.current && requestId === historyRequestRef.current && activeId === caseId) {
        setError(cause instanceof Error ? cause.message : "تعذر تحميل سجل الحالة");
      }
    }
  }

  return {
    cases, activeId, messages, subject, body, reply, status, busy, loading, error, noticeHistory,
    setSubject, setBody, setReply,
    loadCases, openCase, createCase, sendReply, updateStatus, loadStatusHistory,
  };
}
