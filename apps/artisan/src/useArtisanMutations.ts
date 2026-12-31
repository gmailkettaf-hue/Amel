import { useEffect, useRef } from "react";
import { api, runAction } from "@amal/ui";
import type { Profile, RequestRow, PortfolioItem } from "./types";

type MutationState = {
  profile: Profile | null;
  displayName: string;
  bio: string;
  commune: string;
  years: string;
  categoryId: string;
  title: string;
  description: string;
  priceMin: string;
  priceMax: string;
  quoteAmount: Record<string, string>;
  quoteDays: Record<string, string>;
  quoteText: Record<string, string>;
  setBusy: (busy: boolean) => void;
  setError: (message: string) => void;
  setNotice: (message: string) => void;
  setProfile: (profile: Profile | null) => void;
  setTitle: (value: string) => void;
  setDescription: (value: string) => void;
  setPriceMin: (value: string) => void;
  setPriceMax: (value: string) => void;
  setRequests: (update: RequestRow[] | ((current: RequestRow[]) => RequestRow[])) => void;
  load: () => Promise<void>;
};

export function useArtisanMutations(state: MutationState) {
  const mountedRef = useRef(false);
  const pendingQuotesRef = useRef(new Set<string>());
  const generationRef = useRef(0);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  function invalidatePendingActions() {
    generationRef.current += 1;
    pendingQuotesRef.current.clear();
  }

  const {
    profile, displayName, bio, commune, years, categoryId, title, description, priceMin, priceMax,
    quoteAmount, quoteDays, quoteText, setBusy, setError, setNotice, setProfile, setTitle,
    setDescription, setPriceMin, setPriceMax, setRequests, load,
  } = state;

  async function submitForReview() {
    if (!mountedRef.current) return;
    const generation = generationRef.current;
    await runAction(() => api("/api/v1/artisans/me/submit", { method: "POST" }), {
      fallbackError: "تعذرت إعادة الإرسال", setBusy, setError,
      shouldUpdate: () => mountedRef.current && generation === generationRef.current,
      onSuccess: async () => { await load(); if (mountedRef.current && generation === generationRef.current) setNotice("تمت إعادة إرسال الملف للمراجعة."); },
    });
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!mountedRef.current) return;
    const generation = generationRef.current;
    await runAction(() => api("/api/v1/artisans/me", {
      method: "PATCH",
      body: JSON.stringify({ displayName, bio, commune, yearsExperience: Number(years) }),
    }), {
      fallbackError: "تعذر الحفظ", setBusy, setError,
      shouldUpdate: () => mountedRef.current && generation === generationRef.current,
      onSuccess: async () => { await load(); if (mountedRef.current && generation === generationRef.current) setNotice("تم حفظ الملف المهني."); },
    });
  }

  async function toggleAvailability() {
    if (!mountedRef.current || !profile) return;
    const generation = generationRef.current;
    const current = profile;
    const next = !current.isAvailable;
    await runAction(() => api("/api/v1/artisans/me", {
      method: "PATCH",
      body: JSON.stringify({ isAvailable: next }),
    }), {
      fallbackError: "تعذر تحديث حالة التوفر", setBusy, setError,
      shouldUpdate: () => mountedRef.current && generation === generationRef.current,
      onSuccess: () => {
        setProfile({ ...current, isAvailable: next });
        setNotice(next ? "أصبحت متاحاً لاستقبال الطلبات." : "تم إيقاف استقبال الطلبات مؤقتاً.");
      },
    });
  }

  async function add(event: React.FormEvent) {
    event.preventDefault();
    if (!mountedRef.current) return;
    const generation = generationRef.current;
    await runAction(() => api("/api/v1/artisans/me/offerings", {
      method: "POST",
      body: JSON.stringify({
        categoryId, title, description,
        priceMin: priceMin === "" ? null : Number(priceMin),
        priceMax: priceMax === "" ? null : Number(priceMax),
        priceType: priceMin !== "" ? "starting_at" : "quote",
      }),
    }), {
      fallbackError: "تعذر إضافة الخدمة", setBusy, setError,
      shouldUpdate: () => mountedRef.current && generation === generationRef.current,
      onSuccess: async () => {
        setTitle(""); setDescription(""); setPriceMin(""); setPriceMax("");
        await load();
        if (mountedRef.current && generation === generationRef.current) setNotice("تم نشر الخدمة.");
      },
    });
  }

  async function remove(id: string) {
    if (!mountedRef.current) return;
    const generation = generationRef.current;
    await runAction(() => api(`/api/v1/artisans/me/offerings/${id}`, { method: "DELETE" }), {
      fallbackError: "تعذر إلغاء النشر", setBusy, setError,
      shouldUpdate: () => mountedRef.current && generation === generationRef.current,
      onSuccess: async () => { await load(); if (mountedRef.current && generation === generationRef.current) setNotice("تم إلغاء نشر الخدمة."); },
    });
  }

  async function updateService(id: string, status: "in_progress") {
    if (!mountedRef.current) return;
    const generation = generationRef.current;
    await runAction(() => api(`/api/v1/services/${id}/status`, {
      method: "PATCH", body: JSON.stringify({ status }),
    }), {
      fallbackError: "تعذر تحديث الخدمة", setBusy, setError,
      shouldUpdate: () => mountedRef.current && generation === generationRef.current,
      onSuccess: async () => { setNotice("تم تحديث حالة الخدمة."); await load(); },
    });
  }

  async function updatePortfolioItem(item: PortfolioItem, patch: { position?: number; status?: "active" | "hidden" }) {
    if (!mountedRef.current) return;
    const generation = generationRef.current;
    await runAction(() => api(`/api/v1/artisans/me/portfolio/${item.id}`, {
      method: "PATCH", body: JSON.stringify(patch),
    }), {
      fallbackError: "تعذر تحديث عنصر المعرض", setBusy, setError,
      shouldUpdate: () => mountedRef.current && generation === generationRef.current,
      onSuccess: async () => { await load(); if (mountedRef.current && generation === generationRef.current) setNotice("تم تحديث عنصر معرض الأعمال."); },
    });
  }

  async function deletePortfolioItem(item: PortfolioItem) {
    if (!mountedRef.current) return;
    const generation = generationRef.current;
    await runAction(() => api(`/api/v1/artisans/me/portfolio/${item.id}`, { method: "DELETE" }), {
      fallbackError: "تعذر حذف العنصر", setBusy, setError,
      shouldUpdate: () => mountedRef.current && generation === generationRef.current,
      onSuccess: async () => { await load(); if (mountedRef.current && generation === generationRef.current) setNotice("تم حذف العنصر من معرضك."); },
    });
  }

  async function submitQuote(event: React.FormEvent, requestId: string) {
    event.preventDefault();
    if (!mountedRef.current) return;
    const generation = generationRef.current;
    const pendingKey = `${generation}:${requestId}`;
    if (pendingQuotesRef.current.has(pendingKey)) return;
    pendingQuotesRef.current.add(pendingKey);
    try {
      await runAction(() => api("/api/v1/quotes", {
      method: "POST",
      body: JSON.stringify({
        requestId,
        amount: Number(quoteAmount[requestId]),
        description: quoteText[requestId] || undefined,
        estimatedDays: quoteDays[requestId] ? Number(quoteDays[requestId]) : undefined,
      }),
    }), {
      fallbackError: "تعذر إرسال العرض", setBusy, setError,
      shouldUpdate: () => mountedRef.current && generation === generationRef.current,
      onSuccess: () => {
        setNotice("تم إرسال عرض السعر.");
        setRequests(rows => rows.filter(row => row.id !== requestId));
      },
      });
    } finally {
      pendingQuotesRef.current.delete(pendingKey);
    }
  }

  return { submitForReview, save, toggleAvailability, add, remove, updateService, updatePortfolioItem, deletePortfolioItem, submitQuote, invalidatePendingActions };
}
