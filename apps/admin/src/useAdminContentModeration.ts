import { useEffect, useRef, useState } from "react";
import { api, isStaleSessionRequest, runAction } from "@amal/ui";
import type { PendingReel, ManagedReel, ReelReport, PortfolioComment, PublicationAudit } from "./types";

type AdminContentModerationOptions = {
  setBusy: (busy: boolean) => void;
  setError: (message: string) => void;
  setNotice: (message: string) => void;
  reload: () => Promise<void>;
};

/** Owns moderation queues and review actions for Reels and artisan portfolio content. */
export function useAdminContentModeration({ setBusy, setError, setNotice, reload }: AdminContentModerationOptions) {
  const mountedRef = useRef(false);
  const generationRef = useRef(0);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);
  const [pendingReels, setPendingReels] = useState<PendingReel[]>([]);
  const [managedReels, setManagedReels] = useState<ManagedReel[]>([]);
  const [reelReports, setReelReports] = useState<ReelReport[]>([]);
  const [portfolioComments, setPortfolioComments] = useState<PortfolioComment[]>([]);
  const [publicationAudit, setPublicationAudit] = useState<PublicationAudit[]>([]);

  async function loadContentModeration(isCurrent: () => boolean, onPartialError: (label: string) => void) {
    if (!mountedRef.current || !isCurrent()) return false;
    try {
      const result = await api<{ items: PendingReel[] }>("/api/v1/admin/reels/pending");
      if (!mountedRef.current || !isCurrent()) return false;
      setPendingReels(result?.items ?? []);
    } catch (error) {
      if (!mountedRef.current || isStaleSessionRequest(error) || !isCurrent()) return false;
      setPendingReels([]);
      onPartialError("مراجعة Reels");
    }
    if (!mountedRef.current || !isCurrent()) return false;
    try {
      const result = await api<{ items: ManagedReel[] }>("/api/v1/admin/reels/manage");
      if (!mountedRef.current || !isCurrent()) return false;
      setManagedReels(result?.items ?? []);
    } catch (error) {
      if (!mountedRef.current || isStaleSessionRequest(error) || !isCurrent()) return false;
      setManagedReels([]);
      onPartialError("إدارة توزيع Reels");
    }
    if (!mountedRef.current || !isCurrent()) return false;
    try {
      const result = await api<{ items: ReelReport[] }>("/api/v1/admin/reels/reports");
      if (!mountedRef.current || !isCurrent()) return false;
      setReelReports(result?.items ?? []);
    } catch (error) {
      if (!mountedRef.current || isStaleSessionRequest(error) || !isCurrent()) return false;
      setReelReports([]);
      onPartialError("بلاغات Reels");
    }
    if (!mountedRef.current || !isCurrent()) return false;
    try {
      const result = await api<{ items: PortfolioComment[] }>("/api/v1/admin/artisan-portfolio/comments");
      if (!mountedRef.current || !isCurrent()) return false;
      setPortfolioComments(result?.items ?? []);
    } catch (error) {
      if (!mountedRef.current || isStaleSessionRequest(error) || !isCurrent()) return false;
      setPortfolioComments([]);
      onPartialError("تعليقات معرض الحرفيين");
    }
    if (!mountedRef.current || !isCurrent()) return false;
    try {
      const result = await api<{ items: PublicationAudit[] }>("/api/v1/admin/reels/publication-audit");
      if (!mountedRef.current || !isCurrent()) return false;
      setPublicationAudit(result?.items ?? []);
    } catch (error) {
      if (!mountedRef.current || isStaleSessionRequest(error) || !isCurrent()) return false;
      setPublicationAudit([]);
      onPartialError("سجل نشر Reels");
    }
    return isCurrent();
  }

  function clearContentModerationState() {
    generationRef.current += 1;
    setPendingReels([]);
    setManagedReels([]);
    setReelReports([]);
    setPortfolioComments([]);
    setPublicationAudit([]);
  }

  async function performMutation(action: () => Promise<unknown>, successMessage: string, fallbackError: string) {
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

  async function reviewReel(id: string, decision: "approve" | "reject") {
    if (!mountedRef.current) return;
    await performMutation(
      () => api(`/api/v1/admin/reels/${id}/review`, { method: "PATCH", body: JSON.stringify({ decision }) }),
      decision === "approve" ? "تم اعتماد المقطع ونشره." : "تم رفض المقطع.",
      "تعذر مراجعة المقطع",
    );
  }

  async function updateReelPriority(id: string, priority: number) {
    if (!mountedRef.current) return;
    await performMutation(
      () => api(`/api/v1/admin/reels/${encodeURIComponent(id)}/priority`, {
        method: "PATCH",
        body: JSON.stringify({ priority }),
      }),
      "تم تحديث أولوية المقطع في الخلاصة.",
      "تعذر تحديث أولوية المقطع",
    );
  }

  async function updateReelDistribution(id: string, state: ManagedReel["distribution_state"], endsAt: number | null) {
    if (!mountedRef.current) return;
    await performMutation(
      () => api(`/api/v1/admin/reels/${encodeURIComponent(id)}/distribution`, {
        method: "PATCH",
        body: JSON.stringify({ state, endsAt }),
      }),
      state === "active" ? "تم تفعيل توزيع المقطع." : state === "paused" ? "تم إيقاف توزيع المقطع مؤقتاً." : "تم تحديث مدة توزيع المقطع.",
      "تعذر تحديث توزيع المقطع",
    );
  }

  async function reviewReelReport(id: string, status: "reviewing" | "resolved" | "dismissed") {
    if (!mountedRef.current) return;
    await performMutation(
      () => api(`/api/v1/admin/reels/reports/${id}/review`, { method: "PATCH", body: JSON.stringify({ status }) }),
      "تم تحديث بلاغ Reels وتسجيل الإجراء.",
      "تعذر تحديث بلاغ Reels",
    );
  }

  async function reviewPortfolioComment(id: string, action: "hide" | "restore" | "delete") {
    if (!mountedRef.current) return;
    await performMutation(
      () => api(`/api/v1/admin/artisan-portfolio/comments/${id}`, { method: "PATCH", body: JSON.stringify({ action }) }),
      action === "hide" ? "تم إخفاء التعليق." : action === "restore" ? "تمت استعادة التعليق." : "تم حذف التعليق المخالف.",
      "تعذرت مراجعة التعليق",
    );
  }


  return {
    pendingReels, managedReels, reelReports, portfolioComments, publicationAudit,
    loadContentModeration, clearContentModerationState, reviewReel, updateReelDistribution, updateReelPriority, reviewReelReport, reviewPortfolioComment,
  };
}
