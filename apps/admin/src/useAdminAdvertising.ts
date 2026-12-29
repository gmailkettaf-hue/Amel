import { useState } from "react";
import { api, isStaleSessionRequest } from "@amal/ui";
import type { PendingCampaign } from "./types";

type AdminAdvertisingOptions = {
  setBusy: (busy: boolean) => void;
  setError: (message: string) => void;
  setNotice: (message: string) => void;
  reload: () => Promise<void>;
};

/** Owns campaign review, scheduling, activation, and deletion workflows. */
export function useAdminAdvertising({ setBusy, setError, setNotice, reload }: AdminAdvertisingOptions) {
  const [pendingCampaigns, setPendingCampaigns] = useState<PendingCampaign[]>([]);
  const [managedCampaigns, setManagedCampaigns] = useState<PendingCampaign[]>([]);

  async function loadAdminCampaigns(isCurrent: () => boolean, onPartialError: (label: string) => void) {
    try {
      const result = await api<{ campaigns: PendingCampaign[] }>("/api/v1/advertising/admin/pending");
      if (!isCurrent()) return false;
      setPendingCampaigns(result?.campaigns ?? []);
    } catch (error) {
      if (isStaleSessionRequest(error) || !isCurrent()) return false;
      setPendingCampaigns([]);
      onPartialError("مراجعة الإعلانات");
    }
    if (!isCurrent()) return false;
    try {
      const result = await api<{ campaigns: PendingCampaign[] }>("/api/v1/advertising/admin/campaigns");
      if (!isCurrent()) return false;
      setManagedCampaigns(result?.campaigns ?? []);
    } catch (error) {
      if (isStaleSessionRequest(error) || !isCurrent()) return false;
      setManagedCampaigns([]);
      onPartialError("إدارة الإعلانات المنشورة");
    }
    return isCurrent();
  }

  function clearAdvertisingState() {
    setPendingCampaigns([]);
    setManagedCampaigns([]);
  }

  async function reviewCampaign(id: string, decision: "approve" | "reject") {
    setBusy(true);
    setError("");
    try {
      await api(`/api/v1/advertising/admin/campaigns/${id}/review`, {
        method: "PATCH", body: JSON.stringify({ decision }),
      });
      setNotice(decision === "approve" ? "تم اعتماد الحملة الإعلانية." : "تم رفض الحملة الإعلانية.");
      await reload();
    } catch (error) {
      if (isStaleSessionRequest(error)) return;
      setError(error instanceof Error ? error.message : "تعذرت مراجعة الحملة");
    } finally {
      setBusy(false);
    }
  }

  async function createAdminCampaign(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setBusy(true);
    setError("");
    try {
      const startsAt = new Date(String(form.get("startsAt"))).getTime();
      const endsAt = new Date(String(form.get("endsAt"))).getTime();
      await api("/api/v1/advertising/admin/campaigns", {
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
      });
      formElement.reset();
      setNotice("تم إنشاء الإعلان واعتماده. لم يُنشر بعد؛ فعّله من قائمة الإعلانات.");
      await reload();
    } catch (error) {
      if (isStaleSessionRequest(error)) return;
      setError(error instanceof Error ? error.message : "تعذر إنشاء الإعلان");
    } finally {
      setBusy(false);
    }
  }

  async function updateCampaignSchedule(event: React.FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await api("/api/v1/advertising/admin/campaigns/" + id + "/schedule", {
        method: "PATCH",
        body: JSON.stringify({
          startsAt: new Date(String(form.get("startsAt"))).getTime(),
          endsAt: new Date(String(form.get("endsAt"))).getTime(),
        }),
      });
      setNotice("تم تحديث موعد الإعلان.");
      await reload();
    } catch (error) {
      if (isStaleSessionRequest(error)) return;
      setError(error instanceof Error ? error.message : "تعذر تعديل الموعد");
    } finally {
      setBusy(false);
    }
  }

  async function setCampaignActivation(id: string, active: boolean) {
    setBusy(true);
    setError("");
    try {
      await api("/api/v1/advertising/admin/campaigns/" + id + "/" + (active ? "activate" : "pause"), { method: "POST" });
      setNotice(active ? "تم تفعيل الإعلان." : "تم إيقاف الإعلان.");
      await reload();
    } catch (error) {
      if (isStaleSessionRequest(error)) return;
      setError(error instanceof Error ? error.message : "تعذر تحديث حالة الإعلان");
    } finally {
      setBusy(false);
    }
  }

  async function deleteCampaign(id: string) {
    if (!window.confirm("سيُحذف الإعلان وبيانات قياسه نهائياً. هل تريد المتابعة؟")) return;
    setBusy(true);
    setError("");
    try {
      await api("/api/v1/advertising/admin/campaigns/" + id, { method: "DELETE" });
      setNotice("تم حذف الإعلان.");
      await reload();
    } catch (error) {
      if (isStaleSessionRequest(error)) return;
      setError(error instanceof Error ? error.message : "تعذر حذف الإعلان");
    } finally {
      setBusy(false);
    }
  }

  return {
    pendingCampaigns, managedCampaigns,
    loadAdminCampaigns, clearAdvertisingState, reviewCampaign, createAdminCampaign,
    updateCampaignSchedule, setCampaignActivation, deleteCampaign,
  };
}
