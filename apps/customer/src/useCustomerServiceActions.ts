import { useRef, useState, type FormEvent } from "react";
import { api, isStaleSessionRequest, runAction } from "@amal/ui";
import type { Quote, View } from "./types";

type ServiceActionsOptions = {
  categoryId: string;
  requestTitle: string;
  requestDescription: string;
  requestCommune: string;
  reviewRatings: Record<string, string>;
  reviewComments: Record<string, string>;
  setCategoryId: (value: string) => void;
  setRequestTitle: (value: string) => void;
  setRequestDescription: (value: string) => void;
  setRequestCommune: (value: string) => void;
  setBusy: (busy: boolean) => void;
  setError: (message: string) => void;
  setNotice: (message: string) => void;
  setView: (view: View) => void;
  loadRequests: () => Promise<void>;
};

export function useCustomerServiceActions(options: ServiceActionsOptions) {
  const {
    categoryId, requestTitle, requestDescription, requestCommune, reviewRatings, reviewComments,
    setCategoryId, setRequestTitle, setRequestDescription, setRequestCommune,
    setBusy, setError, setNotice, setView, loadRequests,
  } = options;
  const quotesLoadRef = useRef<Record<string, number>>({});
  const [quotes, setQuotes] = useState<Record<string, Quote[]>>({});

  async function loadQuotes(requestId: string) {
    const version = (quotesLoadRef.current[requestId] ?? 0) + 1;
    quotesLoadRef.current[requestId] = version;
    try {
      const result = await api<{ quotes: Quote[] }>(`/api/v1/quotes/request/${requestId}`);
      if (quotesLoadRef.current[requestId] === version) {
        setQuotes(current => ({ ...current, [requestId]: result.quotes ?? [] }));
      }
    } catch (cause) {
      if (isStaleSessionRequest(cause)) return;
      if (quotesLoadRef.current[requestId] === version) {
        setError(cause instanceof Error ? cause.message : "تعذر تحميل العروض");
      }
    }
  }

  async function completeService(serviceId: string) {
    await runAction(() => api(`/api/v1/services/${serviceId}/status`, {
      method: "PATCH", body: JSON.stringify({ status: "completed" }),
    }), {
      fallbackError: "تعذر إتمام الخدمة", setBusy, setError,
      onSuccess: async () => { setNotice("تم تأكيد إتمام الخدمة."); await loadRequests(); },
    });
  }

  async function submitReview(event: FormEvent, serviceId: string) {
    event.preventDefault();
    await runAction(() => api("/api/v1/reviews", {
      method: "POST",
      body: JSON.stringify({
        serviceId,
        rating: Number(reviewRatings[serviceId]),
        comment: reviewComments[serviceId] || undefined,
      }),
    }), {
      fallbackError: "تعذر إرسال التقييم", setBusy, setError,
      onSuccess: async () => { setNotice("شكراً لك، تم إرسال تقييمك."); await loadRequests(); },
    });
  }

  async function decide(quoteId: string, decision: "accepted" | "rejected") {
    await runAction(() => api(`/api/v1/quotes/${quoteId}/decision`, {
      method: "PATCH", body: JSON.stringify({ decision }),
    }), {
      fallbackError: "تعذر اتخاذ القرار", setBusy, setError,
      onSuccess: async () => {
        setNotice(decision === "accepted" ? "تم قبول العرض وإنشاء طلب الخدمة." : "تم رفض العرض.");
        await loadRequests();
      },
    });
  }

  async function createRequest(event: FormEvent) {
    event.preventDefault();
    await runAction(() => api<{ id: string }>("/api/v1/requests", {
      method: "POST",
      body: JSON.stringify({
        categoryId,
        title: requestTitle,
        description: requestDescription,
        commune: requestCommune,
      }),
    }), {
      fallbackError: "تعذر إرسال الطلب", setBusy, setError,
      onSuccess: async result => {
        setNotice(`تم إرسال طلبك بنجاح: ${result.id}`);
        setCategoryId("");
        setRequestTitle("");
        setRequestDescription("");
        setRequestCommune("");
        await loadRequests();
        setView("home");
      },
    });
  }

  function resetQuotes() {
    quotesLoadRef.current = {};
    setQuotes({});
  }

  return { quotes, setQuotes, loadQuotes, completeService, submitReview, decide, createRequest, resetQuotes };
}
