import { useEffect, useState } from "react";
import { api } from "@amal/ui";
import type { ArtisanDirectoryResponse, ArtisanPreview, Category } from "./artisanDirectoryTypes";

const PAGE_SIZE = 12;

/** Loads the public directory in stable, bounded pages and appends without duplicates. */
export function useArtisanDirectory() {
  const [artisans, setArtisans] = useState<ArtisanPreview[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void api<{ categories: Category[] }>("/api/v1/catalog/categories")
      .then(result => { if (active) setCategories(result.categories ?? []); })
      .catch(() => { if (active) setCategories([]); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(offset === 0);
    setLoadingMore(offset > 0);
    setError("");
    const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) });
    if (appliedQuery.trim().length >= 2) params.set("q", appliedQuery.trim());
    if (categoryId) params.set("categoryId", categoryId);
    void api<ArtisanDirectoryResponse>("/api/v1/artisans?" + params.toString())
      .then(result => {
        if (!active) return;
        const batch = result.artisans ?? [];
        setArtisans(current => offset === 0 ? batch : [
          ...current,
          ...batch.filter(item => !current.some(existing => existing.user_id === item.user_id && existing.offering_id === item.offering_id)),
        ]);
        setHasMore(result.hasMore ?? batch.length === PAGE_SIZE);
      })
      .catch(reason => {
        if (!active) return;
        if (offset === 0) setArtisans([]);
        setError(reason instanceof Error ? reason.message : "تعذر تحميل الحرفيين حالياً.");
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setLoadingMore(false);
        }
      });
    return () => { active = false; };
  }, [offset, appliedQuery, categoryId]);

  function applySearch(): void {
    setOffset(0);
    setAppliedQuery(query.trim());
  }

  function selectCategory(category: Category): void {
    setCategoryId(current => current === category.id ? "" : category.id);
    setQuery("");
    setAppliedQuery("");
    setOffset(0);
  }

  function clearFilters(): void {
    setCategoryId("");
    setQuery("");
    setAppliedQuery("");
    setOffset(0);
  }

  function loadMore(): void {
    if (hasMore && !loadingMore) setOffset(value => value + PAGE_SIZE);
  }

  return {
    artisans,
    categories,
    query,
    setQuery,
    appliedQuery,
    categoryId,
    hasMore,
    loading,
    loadingMore,
    error,
    applySearch,
    selectCategory,
    clearFilters,
    loadMore,
  };
}
