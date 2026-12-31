import { useRef, useState, type FormEvent } from "react";
import { api, isStaleSessionRequest } from "@amal/ui";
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
    categoryId,
    requestTitle,
    requestDescription,
    requestCommune,
    reviewRatings,
    reviewComments,
    setCategoryId,
    setRequestTitle,
    setRequestDescription,
    setRequestCommune,
    setBusy,
    setError,
    setNotice,
    setView,
    loadRequests,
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
    setBusy(true);
    setError("");

    try {
      await api(`/api/v1/services/${serviceId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: "completed" }),
      });
      setNotice("تم تأكيد إتمام الخدمة.");
      await loadRequests();
    } catch (cause) {
      if (!isStaleSessionRequest(cause)) {
        setError(cause instanceof Error ? cause.message : "تعذر إتمام الخدمة");
      }
    } finally {
      setBusy(false);
    }
  }

  async function submitReview(event: FormEvent, serviceId: string) {
    event.preventDefault();
    setBusy(true);
    setError("");

    try {
      await api("/api/v1/reviews", {
        method: "POST",
        body: JSON.stringify({
          serviceId,
          rating: Number(reviewRatings[serviceId]),
          comment: reviewComments[serviceId] || undefined,
        }),
      });
      setNotice("شكراً لك، تم إرسال تقييمك.");
      await loadRequests();
    } catch (cause) {
      if (!isStaleSessionRequest(cause)) {
        setError(cause instanceof Error ? cause.message : "تعذر إرسال التقييم");
      }
    } finally {
      setBusy(false);
    }
  }

  async function decide(quoteId: string, decision: "accepted" | "rejected") {
    setBusy(true);
    setError("");

    try {
      await api(`/api/v1/quotes/${quoteId}/decision`, {
        method: "PATCH",
        body: JSON.stringify({ decision }),
      });
      setNotice(
        decision === "accepted"
          ? "تم قبول العرض وإنشاء طلب الخدمة."
          : "تم رفض العرض.",
      );
      await loadRequests();
    } catch (cause) {
      if (!isStaleSessionRequest(cause)) {
        setError(cause instanceof Error ? cause.message : "تعذر اتخاذ القرار");
      }
    } finally {
      setBusy(false);
    }
  }

  async function createRequest(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");

    try {
      const result = await api<{ id: string }>("/api/v1/requests", {
        method: "POST",
        body: JSON.stringify({
          categoryId,
          title: requestTitle,
          description: requestDescription,
          commune: requestCommune,
        }),
      });

      setNotice(`تم إرسال طلبك بنجاح: ${result.id}`);
      setCategoryId("");
      setRequestTitle("");
      setRequestDescription("");
      setRequestCommune("");
      await loadRequests();
      setView("home");
    } catch (cause) {
      if (!isStaleSessionRequest(cause)) {
        setError(cause instanceof Error ? cause.message : "تعذر إرسال الطلب");
      }
    } finally {
      setBusy(false);
    }
  }

  function resetQuotes() {
    quotesLoadRef.current = {};
    setQuotes({});
  }

  return {
    quotes,
    setQuotes,
    loadQuotes,
    completeService,
    submitReview,
    decide,
    createRequest,
    resetQuotes,
  };
}
