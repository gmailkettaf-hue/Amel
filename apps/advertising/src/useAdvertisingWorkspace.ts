import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, isStaleSessionRequest, logout, restoreSession, type AmalSession } from "@amal/ui";
import type { Campaign, Creative, Report, ReviewCampaign, Section } from "./types";
import { useAdvertisingCampaignActions } from "./useAdvertisingCampaignActions";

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
  const [uploadProgress, setUploadProgress] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [apiReady, setApiReady] = useState<boolean | null>(null);
  const workspaceRequestRef = useRef(0);
  const mountedRef = useRef(false);
  const isAdmin = Boolean(session?.user.roles.some(role => role === "admin" || role === "super_admin"));

  const loadReviewQueue = useCallback(async (requestId: number) => {
    if (!mountedRef.current) return;
    if (!isAdmin) {
      if (mountedRef.current && requestId === workspaceRequestRef.current) setReviewQueue([]);
      return;
    }
    const result = await api<{ campaigns: ReviewCampaign[] }>("/api/v1/advertising/admin/pending");
    if (mountedRef.current && requestId === workspaceRequestRef.current) setReviewQueue(result.campaigns);
  }, [isAdmin]);

  const loadReports = useCallback(async (items: Campaign[], requestId: number) => {
    if (!mountedRef.current) return;
    const result = await Promise.all(items.map(item =>
      api<Report>(`/api/v1/advertising/campaigns/${item.id}/report`).catch(cause => {
        if (isStaleSessionRequest(cause)) throw cause;
        return null;
      })
    ));
    if (mountedRef.current && requestId === workspaceRequestRef.current) {
      setReports(result.filter((item): item is Report => item !== null));
      if (result.some(item => item === null)) setError("تعذر تحميل نتائج بعض الحملات؛ أعد تحديث مساحة الإعلانات.");
    }
  }, []);

  const loadWorkspace = useCallback(async () => {
    if (!mountedRef.current) return;
    const requestId = ++workspaceRequestRef.current;
    setLoading(true); setError("");
    try {
      if (isAdmin) {
        await loadReviewQueue(requestId);
        if (mountedRef.current && requestId === workspaceRequestRef.current) { setCampaigns([]); setReports([]); setApiReady(true); }
        return;
      }
      const result = await api<{ campaigns: Campaign[] }>("/api/v1/advertising/campaigns/me");
      if (!mountedRef.current || requestId !== workspaceRequestRef.current) return;
      setCampaigns(result.campaigns);
      await Promise.all([loadReviewQueue(requestId), loadReports(result.campaigns, requestId)]);
      if (mountedRef.current && requestId === workspaceRequestRef.current) setApiReady(true);
    } catch (cause) { if (isStaleSessionRequest(cause)) return;
      if (mountedRef.current && requestId === workspaceRequestRef.current) {
        setError(cause instanceof Error ? cause.message : "تعذر تحميل بيانات الإعلانات");
        setApiReady(false);
      }
    } finally {
      if (mountedRef.current && requestId === workspaceRequestRef.current) setLoading(false);
    }
  }, [isAdmin, loadReviewQueue, loadReports]);

  useEffect(() => {
    let active = true;
    mountedRef.current = true;
    void restoreSession()
      .then(current => {
        if (active && current) setSession(current);
      })
      .catch(cause => {
        if (active && !isStaleSessionRequest(cause)) {
          setError(cause instanceof Error ? cause.message : "تعذر استعادة الجلسة. أعد المحاولة.");
        }
      });
    return () => {
      active = false;
      mountedRef.current = false;
      workspaceRequestRef.current += 1;
      creativesRequestRef.current += 1;
    };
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
    if (!mountedRef.current) return;
    workspaceRequestRef.current += 1;
    creativesRequestRef.current += 1;
    campaignActions.invalidatePendingActions();
    updateSelectedId("");
    setBusy(false);
    setLoading(false);
    await logout();
    if (!mountedRef.current) return;
    setSession(null); setCampaigns([]); setReports([]); setReviewQueue([]); setCreatives([]);
    setError(""); setNotice(""); setApiReady(null); setSection("overview");
  }
  async function loadCreatives(id: string) {
    if (!mountedRef.current) return;
    const requestId = ++creativesRequestRef.current;
    updateSelectedId(id);
    setCreatives([]);
    if (!id) return;
    try {
      const result = await api<{ creatives: Creative[] }>(`/api/v1/advertising/campaigns/${id}/creatives`);
      if (mountedRef.current && requestId === creativesRequestRef.current) setCreatives(result.creatives);
    } catch (cause) { if (isStaleSessionRequest(cause)) return;
      if (mountedRef.current && requestId === creativesRequestRef.current) setError(cause instanceof Error ? cause.message : "تعذر تحميل المواد");
    }
  }
  const campaignActions = useAdvertisingCampaignActions({
    selectedCampaign,
    selectedIdRef,
    setBusy,
    setUploadProgress,
    setError,
    setNotice,
    loadWorkspace,
    loadCreatives,
  });

  return {
    session,section,setSection,campaigns,reviewQueue,selectedId,creatives,reports,busy,uploadProgress,loading,error,notice,apiReady,isAdmin,
    selectedCampaign,selectedReport,totals,signOut,...campaignActions,loadWorkspace,loadCreatives,updateSelectedId,
  };
}
