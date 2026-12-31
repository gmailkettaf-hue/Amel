import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, isStaleSessionRequest } from "@amal/ui";
import type { PendingArtisan } from "./types";

type AdminArtisanManagementOptions = {
  setBusy: (busy: boolean) => void;
  setError: (message: string) => void;
  setNotice: (message: string) => void;
  reload: () => Promise<void>;
};

/** Owns admin-created artisan profiles and artisan approval workflows. */
export function useAdminArtisanManagement({ setBusy, setError, setNotice, reload }: AdminArtisanManagementOptions) {
  const mountedRef = useRef(false);
  const generationRef = useRef(0);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);
  const [artisanReviewQueue, setArtisanReviewQueue] = useState<PendingArtisan[]>([]);
  const [artisanReviewReason, setArtisanReviewReason] = useState("");
  const [newArtisanName, setNewArtisanName] = useState("");
  const [newArtisanBio, setNewArtisanBio] = useState("");
  const [newArtisanCommune, setNewArtisanCommune] = useState("");
  const [newArtisanAddress, setNewArtisanAddress] = useState("");
  const [newArtisanYears, setNewArtisanYears] = useState("0");
  const [newArtisanCategory, setNewArtisanCategory] = useState("");
  const [newArtisanService, setNewArtisanService] = useState("");
  const [newArtisanDescription, setNewArtisanDescription] = useState("");

  async function loadAdminArtisans(isCurrent: () => boolean, onPartialError: (label: string) => void) {
    if (!mountedRef.current || !isCurrent()) return;
    try {
      const result = await api<{ items: PendingArtisan[] }>("/api/v1/admin/artisans");
      if (!mountedRef.current || !isCurrent()) return;
      setArtisanReviewQueue(result.items ?? []);
    } catch (error) {
      if (!mountedRef.current || isStaleSessionRequest(error) || !isCurrent()) return;
      setArtisanReviewQueue([]);
      onPartialError("مراجعة ملفات الحرفيين");
    }
  }

  function clearArtisanState() {
    generationRef.current += 1;
    setArtisanReviewQueue([]);
    setArtisanReviewReason("");
    setNewArtisanName("");
    setNewArtisanBio("");
    setNewArtisanCommune("");
    setNewArtisanAddress("");
    setNewArtisanYears("0");
    setNewArtisanCategory("");
    setNewArtisanService("");
    setNewArtisanDescription("");
  }

  async function createAdminArtisan(event: Pick<FormEvent, "preventDefault">) {
    if (!mountedRef.current) return;
    const generation = generationRef.current;
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/v1/admin/artisans", {
        method: "POST",
        body: JSON.stringify({
          displayName: newArtisanName,
          bio: newArtisanBio || null,
          commune: newArtisanCommune,
          addressText: newArtisanAddress.trim() || null,
          yearsExperience: Number(newArtisanYears),
          ...(newArtisanCategory && newArtisanService.trim()
            ? { initialOffering: { categoryId: newArtisanCategory, title: newArtisanService, description: newArtisanDescription || null, priceType: "quote" } }
            : {}),
        }),
      });
      if (!mountedRef.current || generation !== generationRef.current) return;
      setNewArtisanName("");
      setNewArtisanBio("");
      setNewArtisanCommune("");
      setNewArtisanAddress("");
      setNewArtisanYears("0");
      setNewArtisanService("");
      setNewArtisanDescription("");
      setNotice("تم إنشاء ملف الحرفي ومعرّفه الداخلي. الملف بانتظار الاعتماد.");
      await reload();
    } catch (error) {
      if (!mountedRef.current || generation !== generationRef.current || isStaleSessionRequest(error)) return;
      setError(error instanceof Error ? error.message : "تعذرت إضافة الحرفي");
    } finally {
      if (mountedRef.current && generation === generationRef.current) setBusy(false);
    }
  }

  async function deleteAdminArtisan(id: string) {
    if (!mountedRef.current) return;
    const generation = generationRef.current;
    if (!window.confirm("سيُخفى هذا الحرفي من الدليل مع الاحتفاظ بسجلات الطلبات والتقييمات. هل تريد المتابعة؟")) return;
    setBusy(true);
    setError("");
    try {
      await api("/api/v1/admin/artisans/" + id, { method: "DELETE" });
      if (!mountedRef.current || generation !== generationRef.current) return;
      setNotice("تمت إزالة الحرفي من الدليل.");
      await reload();
    } catch (error) {
      if (!mountedRef.current || generation !== generationRef.current || isStaleSessionRequest(error)) return;
      setError(error instanceof Error ? error.message : "تعذرت إزالة الحرفي");
    } finally {
      if (mountedRef.current && generation === generationRef.current) setBusy(false);
    }
  }

  async function reviewArtisan(id: string, decision: "approve" | "reject") {
    if (!mountedRef.current) return;
    const generation = generationRef.current;
    setBusy(true);
    setError("");
    try {
      await api("/api/v1/admin/artisans/" + id + "/review", {
        method: "PATCH",
        body: JSON.stringify({ decision, reason: decision === "reject" ? artisanReviewReason.trim() : undefined }),
      });
      if (!mountedRef.current || generation !== generationRef.current) return;
      setArtisanReviewReason("");
      setNotice(decision === "approve" ? "تم اعتماد الملف المهني وإظهاره في البحث." : "تم رفض الملف وتسجيل سبب الرفض.");
      await reload();
    } catch (error) {
      if (!mountedRef.current || generation !== generationRef.current || isStaleSessionRequest(error)) return;
      setError(error instanceof Error ? error.message : "تعذرت مراجعة ملف الحرفي");
    } finally {
      if (mountedRef.current && generation === generationRef.current) setBusy(false);
    }
  }

  return {
    artisanReviewQueue, artisanReviewReason,
    newArtisanName, newArtisanBio, newArtisanCommune, newArtisanAddress, newArtisanYears,
    newArtisanCategory, newArtisanService, newArtisanDescription,
    setArtisanReviewReason, setNewArtisanName, setNewArtisanBio, setNewArtisanCommune,
    setNewArtisanAddress, setNewArtisanYears, setNewArtisanCategory, setNewArtisanService, setNewArtisanDescription,
    loadAdminArtisans, clearArtisanState, createAdminArtisan, deleteAdminArtisan, reviewArtisan,
  };
}
