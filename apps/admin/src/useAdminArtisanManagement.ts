import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, isStaleSessionRequest, runAction } from "@amal/ui";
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
  const [artisanLoginEmails, setArtisanLoginEmails] = useState<Record<string, string>>({});
  const [newArtisanName, setNewArtisanName] = useState("");
  const [newArtisanEmail, setNewArtisanEmail] = useState("");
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
    setArtisanLoginEmails({});
    setNewArtisanName("");
    setNewArtisanEmail("");
    setNewArtisanBio("");
    setNewArtisanCommune("");
    setNewArtisanAddress("");
    setNewArtisanYears("0");
    setNewArtisanCategory("");
    setNewArtisanService("");
    setNewArtisanDescription("");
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

  async function createAdminArtisan(event: Pick<FormEvent, "preventDefault">) {
    if (!mountedRef.current) return;
    event.preventDefault();
    await performMutation(() => api("/api/v1/admin/artisans", {
      method: "POST",
      body: JSON.stringify({
        displayName: newArtisanName,
        ...(newArtisanEmail.trim() ? { email: newArtisanEmail.trim().toLowerCase() } : {}),
        bio: newArtisanBio || null,
        commune: newArtisanCommune,
        addressText: newArtisanAddress.trim() || null,
        yearsExperience: Number(newArtisanYears),
        ...(newArtisanCategory && newArtisanService.trim()
          ? { initialOffering: { categoryId: newArtisanCategory, title: newArtisanService, description: newArtisanDescription || null, priceType: "quote" } }
          : {}),
      }),
    }), "تم إنشاء ملف الحرفي ومعرّفه الداخلي. الملف بانتظار الاعتماد.", "تعذرت إضافة الحرفي", () => {
      setNewArtisanName("");
      setNewArtisanEmail("");
      setNewArtisanBio("");
      setNewArtisanCommune("");
      setNewArtisanAddress("");
      setNewArtisanYears("0");
      setNewArtisanService("");
      setNewArtisanDescription("");
    });
  }

  async function linkArtisanLoginEmail(id: string) {
    if (!mountedRef.current) return;
    const email = artisanLoginEmails[id]?.trim().toLowerCase() ?? "";
    if (!email) {
      setError("أدخل بريداً إلكترونياً صالحاً بعد التحقق من هوية الحرفي.");
      return;
    }
    await performMutation(() => api(`/api/v1/admin/artisans/${encodeURIComponent(id)}/login-email`, {
      method: "PATCH",
      body: JSON.stringify({ email }),
    }), "تم ربط البريد بملف الحرفي. عليه إنشاء حساب Firebase وتأكيد البريد للدخول بنفس الصلاحيات.", "تعذر ربط بريد الدخول", () => {
      setArtisanLoginEmails(current => ({ ...current, [id]: "" }));
    });
  }

  async function deleteAdminArtisan(id: string) {
    if (!mountedRef.current || !window.confirm("سيُخفى هذا الحرفي من الدليل مع الاحتفاظ بسجلات الطلبات والتقييمات. هل تريد المتابعة؟")) return;
    await performMutation(
      () => api(`/api/v1/admin/artisans/${id}`, { method: "DELETE" }),
      "تمت إزالة الحرفي من الدليل.",
      "تعذرت إزالة الحرفي",
    );
  }

  async function reviewArtisan(id: string, decision: "approve" | "reject") {
    if (!mountedRef.current) return;
    const reason = artisanReviewReason.trim();
    await performMutation(() => api(`/api/v1/admin/artisans/${id}/review`, {
      method: "PATCH",
      body: JSON.stringify({ decision, reason: decision === "reject" ? reason : undefined }),
    }), decision === "approve" ? "تم اعتماد الملف المهني وإظهاره في البحث." : "تم رفض الملف وتسجيل سبب الرفض.", "تعذرت مراجعة ملف الحرفي", () => {
      setArtisanReviewReason("");
    });
  }


  return {
    artisanReviewQueue, artisanReviewReason, artisanLoginEmails,
    newArtisanName, newArtisanEmail, newArtisanBio, newArtisanCommune, newArtisanAddress, newArtisanYears,
    newArtisanCategory, newArtisanService, newArtisanDescription,
    setArtisanReviewReason, setArtisanLoginEmail: (id: string, email: string) => setArtisanLoginEmails(current => ({ ...current, [id]: email })),
    setNewArtisanName, setNewArtisanEmail, setNewArtisanBio, setNewArtisanCommune,
    setNewArtisanAddress, setNewArtisanYears, setNewArtisanCategory, setNewArtisanService, setNewArtisanDescription,
    loadAdminArtisans, clearArtisanState, createAdminArtisan, linkArtisanLoginEmail, deleteAdminArtisan, reviewArtisan,
  };
}
