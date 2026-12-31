import { useEffect, useRef, useState } from "react";
import { api, isStaleSessionRequest } from "@amal/ui";
import type { PendingReel, ReelReport, PortfolioComment, PublicationAudit } from "./types";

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
    setReelReports([]);
    setPortfolioComments([]);
    setPublicationAudit([]);
  }

  async function reviewReel(id: string, decision: "approve" | "reject") {
    if (!mountedRef.current || generation !== generationRef.current) return;
    const generation = generationRef.current;
    setBusy(true);
    setError("");
    try {
      await api(`/api/v1/admin/reels/${id}/review`, { method: "PATCH", body: JSON.stringify({ decision }) });
      if (!mountedRef.current) return;
      setNotice(decision === "approve" ? "تم اعتماد المقطع ونشره." : "تم رفض المقطع.");
      await reload();
    } catch (error) {
      if (!mountedRef.current || generation !== generationRef.current || isStaleSessionRequest(error)) return;
      setError(error instanceof Error ? error.message : "تعذر مراجعة المقطع");
    } finally {
      if (mountedRef.current && generation === generationRef.current) setBusy(false);
    }
  }

  async function reviewReelReport(id: string, status: "reviewing" | "resolved" | "dismissed") {
    if (!mountedRef.current || generation !== generationRef.current) return;
    const generation = generationRef.current;
    setBusy(true);
    setError("");
    try {
      await api(`/api/v1/admin/reels/reports/${id}/review`, { method: "PATCH", body: JSON.stringify({ status }) });
      if (!mountedRef.current) return;
      setNotice("تم تحديث بلاغ Reels وتسجيل الإجراء.");
      await reload();
    } catch (error) {
      if (!mountedRef.current || generation !== generationRef.current || isStaleSessionRequest(error)) return;
      setError(error instanceof Error ? error.message : "تعذر تحديث بلاغ Reels");
    } finally {
      if (mountedRef.current && generation === generationRef.current) setBusy(false);
    }
  }

  async function reviewPortfolioComment(id: string, action: "hide" | "restore" | "delete") {
    if (!mountedRef.current || generation !== generationRef.current) return;
    const generation = generationRef.current;
    setBusy(true);
    setError("");
    try {
      await api(`/api/v1/admin/artisan-portfolio/comments/${id}`, { method: "PATCH", body: JSON.stringify({ action }) });
      if (!mountedRef.current) return;
      setNotice(action === "hide" ? "تم إخفاء التعليق." : action === "restore" ? "تمت استعادة التعليق." : "تم حذف التعليق المخالف.");
      await reload();
    } catch (error) {
      if (!mountedRef.current || generation !== generationRef.current || isStaleSessionRequest(error)) return;
      setError(error instanceof Error ? error.message : "تعذرت مراجعة التعليق");
    } finally {
      if (mountedRef.current && generation === generationRef.current) setBusy(false);
    }
  }

  return {
    pendingReels, reelReports, portfolioComments, publicationAudit,
    loadContentModeration, clearContentModerationState, reviewReel, reviewReelReport, reviewPortfolioComment,
  };
}
