import { useEffect, useRef, useState } from "react";
import { api, isStaleSessionRequest, runAction } from "@amal/ui";

type FavoriteActions = {
  setBusy: (busy: boolean) => void;
  setError: (message: string) => void;
};

export function useCustomerFavorites({ setBusy, setError }: FavoriteActions) {
  const lifecycleVersionRef = useRef(0);
  const loadRequestRef = useRef(0);
  const mountedRef = useRef(false);
  const pendingMutationsRef = useRef(new Set<string>());
  const [favoriteArtisanIds, setFavoriteArtisanIds] = useState<string[]>([]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      lifecycleVersionRef.current += 1;
      loadRequestRef.current += 1;
      pendingMutationsRef.current.clear();
    };
  }, []);

  async function loadFavorites() {
    if (!mountedRef.current) return;
    const requestId = ++loadRequestRef.current;
    try {
      const result = await api<{ favorites: Array<{ artisan_id: string }> }>("/api/v1/customers/me/favorites");
      if (mountedRef.current && requestId === loadRequestRef.current) {
        setFavoriteArtisanIds((result.favorites ?? []).map(item => item.artisan_id));
      }
    } catch (cause) {
      if (!mountedRef.current || isStaleSessionRequest(cause) || requestId !== loadRequestRef.current) return;
      setError(cause instanceof Error ? cause.message : "تعذر تحميل المفضّلة");
    }
  }

  async function toggleFavorite(artisanId: string) {
    if (!mountedRef.current) return;
    const lifecycleVersion = lifecycleVersionRef.current;
    const pendingKey = `${lifecycleVersion}:${artisanId}`;
    if (pendingMutationsRef.current.has(pendingKey)) return;
    pendingMutationsRef.current.add(pendingKey);
    const isFavorite = favoriteArtisanIds.includes(artisanId);
    try {
      await runAction(
        () => api(`/api/v1/customers/me/favorites/${artisanId}`, {
          method: isFavorite ? "DELETE" : "POST",
          body: isFavorite ? undefined : "{}",
        }),
        {
          fallbackError: "تعذر تحديث المفضّلة",
          setBusy,
          setError,
          shouldUpdate: () => mountedRef.current && lifecycleVersion === lifecycleVersionRef.current,
          onSuccess: async () => {
            if (mountedRef.current && lifecycleVersion === lifecycleVersionRef.current) await loadFavorites();
          },
        },
      );
    } finally {
      pendingMutationsRef.current.delete(pendingKey);
    }
  }

  function clearFavorites() {
    lifecycleVersionRef.current += 1;
    loadRequestRef.current += 1;
    pendingMutationsRef.current.clear();
    setFavoriteArtisanIds([]);
  }

  return {
    favoriteArtisanIds,
    setFavoriteArtisanIds,
    loadFavorites,
    toggleFavorite,
    clearFavorites,
  };
}
