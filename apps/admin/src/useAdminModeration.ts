import { useEffect, useRef, useState } from "react";
import { api, runAction } from "@amal/ui";
import type { Case } from "./types";

type AdminModerationOptions = {
  setBusy: (busy: boolean) => void;
  setError: (message: string) => void;
  setNotice: (message: string) => void;
  reload: () => Promise<void>;
};

/** Owns moderation cases, filters, counters, and case decisions. */
export function useAdminModeration({ setBusy, setError, setNotice, reload }: AdminModerationOptions) {
  const mountedRef = useRef(true);
  const generationRef = useRef(0);
  const [cases, setCases] = useState<Case[]>([]);
  const [filter, setFilter] = useState("open");
  const [query, setQuery] = useState("");

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  function clearModerationState() {
    generationRef.current += 1;
    setCases([]);
    setFilter("open");
    setQuery("");
  }

  async function decide(id: string, status: "reviewing" | "resolved" | "dismissed") {
    if (!mountedRef.current) return;
    const generation = generationRef.current;
    await runAction(
      () => api(`/api/v1/admin/moderation/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }),
      {
        fallbackError: "تعذر تحديث البلاغ",
        setBusy,
        setError,
        shouldUpdate: () => mountedRef.current && generation === generationRef.current,
        onSuccess: async () => {
          if (!mountedRef.current || generation !== generationRef.current) return;
          setNotice("تم تحديث حالة البلاغ وتسجيل الإجراء.");
          await reload();
        },
      },
    );
  }

  const visible = cases.filter(item => {
    const statusMatch = filter === "all" ||
      (filter === "open" && (item.status === "pending" || item.status === "reviewing")) ||
      item.status === filter;
    const term = query.trim().toLocaleLowerCase("ar");
    const textMatch = !term || [
      item.target_type, item.target_id, item.reporter_id, item.reason, item.status,
    ].some(value => value.toLocaleLowerCase("ar").includes(term));
    return statusMatch && textMatch;
  });
  const pendingCount = cases.filter(item => item.status === "pending").length;
  const reviewingCount = cases.filter(item => item.status === "reviewing").length;
  const resolvedCount = cases.filter(item => item.status === "resolved").length;

  return {
    cases, setCases, filter, setFilter, query, setQuery,
    clearModerationState, decide, visible, pendingCount, reviewingCount, resolvedCount,
  };
}
