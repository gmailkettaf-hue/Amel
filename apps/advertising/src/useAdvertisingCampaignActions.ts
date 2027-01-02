import { useEffect, useRef, type FormEvent, type MutableRefObject } from "react";
import { api, runAction, uploadApiWithProgress } from "@amal/ui";
import type { Campaign } from "./types";

type CampaignActions = {
  selectedCampaign: Campaign | null;
  selectedIdRef: MutableRefObject<string>;
  setBusy: (busy: boolean) => void;
  setUploadProgress: (progress: number) => void;
  setError: (message: string) => void;
  setNotice: (message: string) => void;
  loadWorkspace: () => Promise<void>;
  loadCreatives: (campaignId: string) => Promise<void>;
};

export function useAdvertisingCampaignActions({
  selectedCampaign, selectedIdRef, setBusy, setUploadProgress, setError, setNotice, loadWorkspace, loadCreatives,
}: CampaignActions) {
  const mountedRef = useRef(false);
  const generationRef = useRef(0);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  function invalidatePendingActions() {
    generationRef.current += 1;
  }

  async function createCampaign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!mountedRef.current) return;
    const generation = generationRef.current;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setNotice("");
    await runAction(async () => {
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
    }, {
      fallbackError: "تعذر إنشاء الحملة", setBusy, setError,
      shouldUpdate: () => mountedRef.current && generation === generationRef.current,
      onSuccess: async () => {
        formElement.reset();
        setNotice("تم إنشاء طلب الإعلان كمسودة. أضف مادته ثم أرسله للمراجعة.");
        await loadWorkspace();
      },
    });
  }

  async function addCreative(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!mountedRef.current || !selectedCampaign) return;
    const generation = generationRef.current;
    const targetCampaignId = selectedCampaign.id;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setNotice("");
    const file = form.get("asset");
    if (!(file instanceof File) || file.size === 0) {
      setError("اختر صورة أو فيديو قبل إضافة المادة الإعلانية.");
      return;
    }
    setUploadProgress(0);
    await runAction(async () => {
      const uploaded = await uploadApiWithProgress<{ assetId: string }>("/api/v1/advertising/uploads", file, setUploadProgress);
      try {
        await api(`/api/v1/advertising/campaigns/${targetCampaignId}/creatives`, {
          method: "POST",
          body: JSON.stringify({ title: String(form.get("title")), assetId: uploaded.assetId, destinationUrl: String(form.get("destinationUrl")) }),
        });
      } catch (error) {
        await api(`/api/v1/advertising/uploads/${uploaded.assetId}`, { method: "DELETE" }).catch(() => undefined);
        throw error;
      }
    }, {
      fallbackError: "تعذرت إضافة المادة", setBusy, setError,
      shouldUpdate: () => mountedRef.current && generation === generationRef.current,
      onSuccess: async () => {
        formElement.reset();
        setUploadProgress(0);
        setNotice("تم رفع المادة وإضافتها إلى الطلب الإعلاني.");
        if (mountedRef.current && generation === generationRef.current && selectedIdRef.current === targetCampaignId) await loadCreatives(targetCampaignId);
        if (mountedRef.current && generation === generationRef.current) await loadWorkspace();
      },
    });
    setUploadProgress(0);
  }

  async function submitCampaign(id: string) {
    if (!mountedRef.current) return;
    const generation = generationRef.current;
    setNotice("");
    await runAction(() => api(`/api/v1/advertising/campaigns/${id}/submit`, { method: "POST" }), {
      fallbackError: "تعذر إرسال الحملة", setBusy, setError,
      shouldUpdate: () => mountedRef.current && generation === generationRef.current,
      onSuccess: async () => {
        setNotice("تم إرسال طلب الإعلان إلى الإدارة للمراجعة.");
        await loadWorkspace();
      },
    });
  }

  async function reviewCampaign(id: string, decision: "approve" | "reject") {
    if (!mountedRef.current) return;
    const generation = generationRef.current;
    const note = decision === "reject" ? window.prompt("سبب الرفض (اختياري):") ?? "" : "";
    setNotice("");
    await runAction(() => api(`/api/v1/advertising/admin/campaigns/${id}/review`, {
      method: "PATCH",
      body: JSON.stringify({ decision, ...(note ? { note } : {}) }),
    }), {
      fallbackError: "تعذرت مراجعة الحملة", setBusy, setError,
      shouldUpdate: () => mountedRef.current && generation === generationRef.current,
      onSuccess: async () => {
        setNotice(decision === "approve" ? "تمت الموافقة على الحملة." : "تم رفض الحملة.");
        await loadWorkspace();
      },
    });
  }

  return { createCampaign, addCreative, submitCampaign, reviewCampaign, invalidatePendingActions };
}
