import { useEffect, useRef, useState } from "react";
import { api, isStaleSessionRequest, runAction } from "@amal/ui";
import type { PendingCampaign } from "./types";

type AdminAdvertisingOptions = {
  setBusy: (busy: boolean) => void;
  setError: (message: string) => void;
  setNotice: (message: string) => void;
  reload: () => Promise<void>;
};

/** Owns campaign review, scheduling, activation, and deletion workflows. */
export function useAdminAdvertising({ setBusy, setError, setNotice, reload }: AdminAdvertisingOptions) {
  const mountedRef = useRef(false);
  const generationRef = useRef(0);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);
  const [pendingCampaigns, setPendingCampaigns] = useState<PendingCampaign[]>([]);
  const [managedCampaigns, setManagedCampaigns] = useState<PendingCampaign[]>([]);

  async function loadAdminCampaigns(isCurrent: () => boolean, onPartialError: (label: string) => void) {
    if (!mountedRef.current || !isCurrent()) return false;
    try {
      const result = await api<{ campaigns: PendingCampaign[] }>("/api/v1/advertising/admin/pending");
      if (!mountedRef.current || !isCurrent()) return false;
      setPendingCampaigns(result?.campaigns ?? []);
    } catch (error) {
      if (!mountedRef.current || isStaleSessionRequest(error) || !isCurrent()) return false;
      setPendingCampaigns([]);
      onPartialError("مراجعة الإعلانات");
    }
    if (!isCurrent()) return false;
    try {
      const result = await api<{ campaigns: PendingCampaign[] }>("/api/v1/advertising/admin/campaigns");
      if (!isCurrent()) return false;
      setManagedCampaigns(result?.campaigns ?? []);
    } catch (error) {
      if (!mountedRef.current || isStaleSessionRequest(error) || !isCurrent()) return false;
      setManagedCampaigns([]);
      onPartialError("إدارة الإعلانات المنشورة");
    }
    return isCurrent();
  }

  function clearAdvertisingState() {
    generationRef.current += 1;
    setPendingCampaigns([]);
    setManagedCampaigns([]);
  }

  async function performMutation(
    action: () => Promise<unknown>,
    successMessage: string,
    fallbackError: string,
    afterSuccess?: () => void,
  ) {
    const generation = generationRef.current;
    await runAction(action, {
      fallbackError,
      setBusy,
      setError,
      shouldUpdate: () => mountedRef.current && generation === generationRef.current,
      onSuccess: async () => {
        afterSuccess?.();
        setNotice(successMessage);
        await reload();
      },
    });
  }

  async function reviewCampaign(id: string, decision: "approve" | "reject") {
    if (!mountedRef.current) return;
    await performMutation(
      () => api(`/api/v1/advertising/admin/campaigns/${id}/review`, {
        method: "PATCH", body: JSON.stringify({ decision }),
      }),
      decision === "approve" ? "تم اعتماد الحملة الإعلانية." : "تم رفض الحملة الإعلانية.",
      "تعذرت مراجعة الحملة",
    );
  }

  async function createAdminCampaign(event: React.FormEvent<HTMLFormElement>) {
    if (!mountedRef.current) return;
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const startsAt = new Date(String(form.get("startsAt"))).getTime();
    const endsAt = new Date(String(form.get("endsAt"))).getTime();
    await performMutation(() => api("/api/v1/advertising/admin/campaigns", {
      method: "POST",
      body: JSON.stringify({
        name: String(form.get("name")),
        objective: String(form.get("objective")),
        budgetMinor: Math.round(Number(form.get("budget")) * 100),
        startsAt, endsAt,
        title: String(form.get("title")),
        assetId: String(form.get("assetId")),
        destinationUrl: String(form.get("destinationUrl")),
      }),
    }), "تم إنشاء الإعلان واعتماده. لم يُنشر بعد؛ فعّله من قائمة الإعلانات.", "تعذر إنشاء الإعلان", () => formElement.reset());
  }

  async function updateCampaignSchedule(event: React.FormEvent<HTMLFormElement>, id: string) {
    if (!mountedRef.current) return;
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await performMutation(() => api(`/api/v1/advertising/admin/campaigns/${id}/schedule`, {
      method: "PATCH",
      body: JSON.stringify({
        startsAt: new Date(String(form.get("startsAt"))).getTime(),
        endsAt: new Date(String(form.get("endsAt"))).getTime(),
      }),
    }), "تم تحديث موعد الإعلان.", "تعذر تعديل الموعد");
  }

  async function setCampaignActivation(id: string, active: boolean) {
    if (!mountedRef.current) return;
    await performMutation(
      () => api(`/api/v1/advertising/admin/campaigns/${id}/${active ? "activate" : "pause"}`, { method: "POST" }),
      active ? "تم تفعيل الإعلان." : "تم إيقاف الإعلان.",
      "تعذر تحديث حالة الإعلان",
    );
  }

  async function deleteCampaign(id: string) {
    if (!mountedRef.current || !window.confirm("سيُحذف الإعلان وبيانات قياسه نهائياً. هل تريد المتابعة؟")) return;
    await performMutation(
      () => api(`/api/v1/advertising/admin/campaigns/${id}`, { method: "DELETE" }),
      "تم حذف الإعلان.",
      "تعذر حذف الإعلان",
    );
  }


  return {
    pendingCampaigns, managedCampaigns,
    loadAdminCampaigns, clearAdvertisingState, reviewCampaign, createAdminCampaign,
    updateCampaignSchedule, setCampaignActivation, deleteCampaign,
  };
}
