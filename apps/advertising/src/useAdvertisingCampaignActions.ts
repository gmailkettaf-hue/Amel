import type { FormEvent, MutableRefObject } from "react";
import { api, isStaleSessionRequest } from "@amal/ui";
import type { Campaign } from "./types";

type CampaignActions = {
  selectedCampaign: Campaign | null;
  selectedIdRef: MutableRefObject<string>;
  setBusy: (busy: boolean) => void;
  setError: (message: string) => void;
  setNotice: (message: string) => void;
  loadWorkspace: () => Promise<void>;
  loadCreatives: (campaignId: string) => Promise<void>;
};

export function useAdvertisingCampaignActions({
  selectedCampaign,
  selectedIdRef,
  setBusy,
  setError,
  setNotice,
  loadWorkspace,
  loadCreatives,
}: CampaignActions) {
  async function createCampaign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);

    setBusy(true);
    setError("");
    setNotice("");

    try {
      const startsAt = new Date(String(form.get("startsAt"))).getTime();
      const endsAt = new Date(String(form.get("endsAt"))).getTime();

      await api("/api/v1/advertising/campaigns", {
        method: "POST",
        body: JSON.stringify({
          name: String(form.get("name")),
          objective: String(form.get("objective")),
          budgetMinor: Math.round(Number(form.get("budget")) * 100),
          startsAt,
          endsAt,
        }),
      });

      formElement.reset();
      setNotice("تم إنشاء طلب الإعلان كمسودة. أضف مادته ثم أرسله للمراجعة.");
      await loadWorkspace();
    } catch (cause) {
      if (!isStaleSessionRequest(cause)) {
        setError(cause instanceof Error ? cause.message : "تعذر إنشاء الحملة");
      }
    } finally {
      setBusy(false);
    }
  }

  async function addCreative(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedCampaign) return;

    const targetCampaignId = selectedCampaign.id;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);

    setBusy(true);
    setError("");
    setNotice("");

    try {
      await api(`/api/v1/advertising/campaigns/${targetCampaignId}/creatives`, {
        method: "POST",
        body: JSON.stringify({
          title: String(form.get("title")),
          assetId: String(form.get("assetId")),
          destinationUrl: String(form.get("destinationUrl")),
        }),
      });

      formElement.reset();
      setNotice("تمت إضافة مادة إلى الطلب الإعلاني.");

      if (selectedIdRef.current === targetCampaignId) {
        await loadCreatives(targetCampaignId);
      }
      await loadWorkspace();
    } catch (cause) {
      if (!isStaleSessionRequest(cause)) {
        setError(cause instanceof Error ? cause.message : "تعذرت إضافة المادة");
      }
    } finally {
      setBusy(false);
    }
  }

  async function submitCampaign(id: string) {
    setBusy(true);
    setError("");
    setNotice("");

    try {
      await api(`/api/v1/advertising/campaigns/${id}/submit`, { method: "POST" });
      setNotice("تم إرسال طلب الإعلان إلى الإدارة للمراجعة.");
      await loadWorkspace();
    } catch (cause) {
      if (!isStaleSessionRequest(cause)) {
        setError(cause instanceof Error ? cause.message : "تعذر إرسال الحملة");
      }
    } finally {
      setBusy(false);
    }
  }

  async function reviewCampaign(id: string, decision: "approve" | "reject") {
    const note = decision === "reject" ? window.prompt("سبب الرفض (اختياري):") ?? "" : "";

    setBusy(true);
    setError("");
    setNotice("");

    try {
      await api(`/api/v1/advertising/admin/campaigns/${id}/review`, {
        method: "PATCH",
        body: JSON.stringify({ decision, ...(note ? { note } : {}) }),
      });

      setNotice(decision === "approve" ? "تمت الموافقة على الحملة." : "تم رفض الحملة.");
      await loadWorkspace();
    } catch (cause) {
      if (!isStaleSessionRequest(cause)) {
        setError(cause instanceof Error ? cause.message : "تعذرت مراجعة الحملة");
      }
    } finally {
      setBusy(false);
    }
  }

  return { createCampaign, addCreative, submitCampaign, reviewCampaign };
}
