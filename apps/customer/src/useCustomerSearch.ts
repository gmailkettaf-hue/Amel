import { useRef, useState, type FormEvent } from "react";
import { api, isStaleSessionRequest } from "@amal/ui";
import type { Artisan } from "./types";

type SearchActions = {
  setBusy: (busy: boolean) => void;
  setError: (message: string) => void;
};

export function useCustomerSearch({ setBusy, setError }: SearchActions) {
  const searchRequestRef = useRef(0);
  const [items, setItems] = useState<Artisan[]>([]);
  const [query, setQuery] = useState("");
  const [commune, setCommune] = useState("");
  const [searchCategoryId, setSearchCategoryId] = useState("");
  const [directoryCategoryId, setDirectoryCategoryId] = useState("");
  const [hasSearched, setHasSearched] = useState(false);

  async function runSearch(categoryId: string, fallbackMessage: string) {
    const requestId = ++searchRequestRef.current;
    setBusy(true);
    setError("");

    try {
      const params = new URLSearchParams();
      if (query.trim().length >= 2) params.set("q", query.trim());
      if (commune.trim()) params.set("commune", commune.trim());
      if (categoryId) params.set("categoryId", categoryId);
      params.set("limit", "30");

      const result = await api<{ artisans: Artisan[] }>(`/api/v1/artisans?${params}`);
      if (requestId !== searchRequestRef.current) return;

      setItems(result.artisans ?? []);
      setHasSearched(true);
    } catch (cause) {
      if (isStaleSessionRequest(cause) || requestId !== searchRequestRef.current) return;
      setError(cause instanceof Error ? cause.message : fallbackMessage);
    } finally {
      if (requestId === searchRequestRef.current) setBusy(false);
    }
  }

  function search(event?: FormEvent) {
    event?.preventDefault();
    return runSearch(searchCategoryId, "تعذر البحث");
  }

  function searchByCategory(categoryId: string) {
    setSearchCategoryId(categoryId);
    return runSearch(categoryId, "تعذر تحميل التخصص");
  }

  function invalidateSearch() {
    searchRequestRef.current += 1;
  }

  return {
    items,
    setItems,
    query,
    setQuery,
    commune,
    setCommune,
    searchCategoryId,
    setSearchCategoryId,
    directoryCategoryId,
    setDirectoryCategoryId,
    hasSearched,
    setHasSearched,
    search,
    searchByCategory,
    invalidateSearch,
  };
}
