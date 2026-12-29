import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, isStaleSessionRequest, logout, restoreSession, type AmalSession } from "@amal/ui";
import type { Campaign, Creative, Report, ReviewCampaign, Section } from "./types";

export function useAdvertisingWorkspace() {

  const [session, setSession] = useState<AmalSession | null>(null);
  const [section, setSection] = useState<Section>("overview");
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [reviewQueue, setReviewQueue] = useState<ReviewCampaign[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const selectedIdRef = useRef("");
  const [creatives, setCreatives] = useState<Creative[]>([]);
  const creativesRequestRef = useRef(0);
  const [reports, setReports] = useState<Report[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [apiReady, setApiReady] = useState<boolean | null>(null);
  const workspaceRequestRef = useRef(0);
  const isAdmin = Boolean(session?.user.roles.some(role => role === "admin" || role === "super_admin"));

  const loadReviewQueue = useCallback(async (requestId: number) => {
    if (!isAdmin) {
      if (requestId === workspaceRequestRef.current) setReviewQueue([]);
      return;
    }
    const result = await api<{ campaigns: ReviewCampaign[] }>("/api/v1/advertising/admin/pending");
    if (requestId === workspaceRequestRef.current) setReviewQueue(result.campaigns);
  }, [isAdmin]);

  const loadReports = useCallback(async (items: Campaign[], requestId: number) => {
    const result = await Promise.all(items.map(item =>
      api<Report>(`/api/v1/advertising/campaigns/${item.id}/report`).catch(cause => {
        if (isStaleSessionRequest(cause)) throw cause;
        return null;
      })
    ));
    if (requestId === workspaceRequestRef.current) {
      setReports(result.filter((item): item is Report => item !== null));
      if (result.some(item => item === null)) setError("تعذر تحميل نتائج بعض الحملات؛ أعد تحديث مساحة الإعلانات.");
    }
  }, []);

  const loadWorkspace = useCallback(async () => {
    const requestId = ++workspaceRequestRef.current;
    setLoading(true); setError("");
    try {
      if (isAdmin) {
        await loadReviewQueue(requestId);
        if (requestId === workspaceRequestRef.current) { setCampaigns([]); setReports([]); setApiReady(true); }
        return;
      }
      const result = await api<{ campaigns: Campaign[] }>("/api/v1/advertising/campaigns/me");
      if (requestId !== workspaceRequestRef.current) return;
      setCampaigns(result.campaigns);
      await Promise.all([loadReviewQueue(requestId), loadReports(result.campaigns, requestId)]);
      if (requestId === workspaceRequestRef.current) setApiReady(true);
    } catch (cause) { if (isStaleSessionRequest(cause)) return;
      if (requestId === workspaceRequestRef.current) {
        setError(cause instanceof Error ? cause.message : "تعذر تحميل بيانات الإعلانات");
        setApiReady(false);
      }
    } finally {
      if (requestId === workspaceRequestRef.current) setLoading(false);
    }
  }, [isAdmin, loadReviewQueue, loadReports]);

  useEffect(() => {
    void restoreSession().then(current => { if (current) setSession(current); }).catch(cause => { if (!isStaleSessionRequest(cause)) setError(cause instanceof Error ? cause.message : "تعذر استعادة الجلسة. أعد المحاولة."); });
  }, []);
  useEffect(() => { if (session) void loadWorkspace(); }, [session, loadWorkspace]);

  const selectedCampaign = campaigns.find(item => item.id === selectedId) ?? null;
  const selectedReport = reports.find(item => item.campaignId === selectedId);
  const totals = useMemo(() => reports.reduce((sum, report) => {
    for (const event of report.events) {
      if (event.event_type === "impression") sum.impressions += event.total;
      if (event.event_type === "click") sum.clicks += event.total;
    }
    return sum;
  }, { impressions: 0, clicks: 0 }), [reports]);

  function updateSelectedId(id: string) {
    selectedIdRef.current = id;
    setSelectedId(id);
  }

  async function signOut() {
    workspaceRequestRef.current += 1;
    creativesRequestRef.current += 1;
    updateSelectedId("");
    await logout(); setSession(null); setCampaigns([]); setReports([]); setReviewQueue([]); setCreatives([]);
    setError(""); setNotice(""); setApiReady(null); setSection("overview");
  }
  async function createCampaign(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const formElement = event.currentTarget; const form = new FormData(formElement);
    setBusy(true); setError(""); setNotice("");
    try {
      const startsAt = new Date(String(form.get("startsAt"))).getTime();
      const endsAt = new Date(String(form.get("endsAt"))).getTime();
      await api("/api/v1/advertising/campaigns", { method: "POST", body: JSON.stringify({
        name: String(form.get("name")), objective: String(form.get("objective")),
        budgetMinor: Math.round(Number(form.get("budget")) * 100), startsAt, endsAt,
      }) });
      formElement.reset(); setNotice("تم إنشاء طلب الإعلان كمسودة. أضف مادته ثم أرسله للمراجعة."); await loadWorkspace();
    } catch (cause) { if (isStaleSessionRequest(cause)) return; setError(cause instanceof Error ? cause.message : "تعذر إنشاء الحملة"); }
    finally { setBusy(false); }
  }
  async function addCreative(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selectedCampaign) return;
    const targetCampaignId = selectedCampaign.id;
    const formElement = event.currentTarget;
    const form = new FormData(formElement); setBusy(true); setError(""); setNotice("");
    try {
      await api(`/api/v1/advertising/campaigns/${selectedCampaign.id}/creatives`, {
        method: "POST", body: JSON.stringify({ title: String(form.get("title")), assetId: String(form.get("assetId")), destinationUrl: String(form.get("destinationUrl")) }),
      });
      formElement.reset(); setNotice("تمت إضافة مادة إلى الطلب الإعلاني.");
      if (selectedIdRef.current === targetCampaignId) await loadCreatives(targetCampaignId);
      await loadWorkspace();
    } catch (cause) { if (isStaleSessionRequest(cause)) return; setError(cause instanceof Error ? cause.message : "تعذرت إضافة المادة"); }
    finally { setBusy(false); }
  }
  async function loadCreatives(id: string) {
    const requestId = ++creativesRequestRef.current;
    updateSelectedId(id);
    setCreatives([]);
    if (!id) return;
    try {
      const result = await api<{ creatives: Creative[] }>(`/api/v1/advertising/campaigns/${id}/creatives`);
      if (requestId === creativesRequestRef.current) setCreatives(result.creatives);
    } catch (cause) { if (isStaleSessionRequest(cause)) return;
      if (requestId === creativesRequestRef.current) setError(cause instanceof Error ? cause.message : "تعذر تحميل المواد");
    }
  }
  async function submitCampaign(id: string) {
    setBusy(true); setError(""); setNotice("");
    try { await api(`/api/v1/advertising/campaigns/${id}/submit`, { method: "POST" }); setNotice("تم إرسال طلب الإعلان إلى الإدارة للمراجعة."); await loadWorkspace(); }
    catch (cause) { if (isStaleSessionRequest(cause)) return; setError(cause instanceof Error ? cause.message : "تعذر إرسال الحملة"); }
    finally { setBusy(false); }
  }
  async function reviewCampaign(id: string, decision: "approve" | "reject") {
    const note = decision === "reject" ? window.prompt("سبب الرفض (اختياري):") ?? "" : "";
    setBusy(true); setError(""); setNotice("");
    try {
      await api(`/api/v1/advertising/admin/campaigns/${id}/review`, { method: "PATCH", body: JSON.stringify({ decision, ...(note ? { note } : {}) }) });
      setNotice(decision === "approve" ? "تمت الموافقة على الحملة." : "تم رفض الحملة."); await loadWorkspace();
    } catch (cause) { if (isStaleSessionRequest(cause)) return; setError(cause instanceof Error ? cause.message : "تعذرت مراجعة الحملة"); }
    finally { setBusy(false); }
  }

  return {
    session,section,setSection,campaigns,reviewQueue,selectedId,creatives,reports,busy,loading,error,notice,apiReady,isAdmin,
    selectedCampaign,selectedReport,totals,signOut,createCampaign,addCreative,loadWorkspace,loadCreatives,
    submitCampaign,reviewCampaign,updateSelectedId,
  };
}
