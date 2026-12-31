import { useRef, useState } from "react";
import { api, isStaleSessionRequest } from "@amal/ui";

type FavoriteActions = {
  setBusy: (busy: boolean) => void;
  setError: (message: string) => void;
};

export function useCustomerFavorites({ setBusy, setError }: FavoriteActions) {
  const lifecycleVersionRef = useRef(0);
  const loadRequestRef = useRef(0);
  const [favoriteArtisanIds, setFavoriteArtisanIds] = useState<string[]>([]);

  async function loadFavorites() {
    const requestId = ++loadRequestRef.current;

    try {
      const result = await api<{ favorites: Array<{ artisan_id: string }> }>(
        "/api/v1/customers/me/favorites",
      );

      if (requestId === loadRequestRef.current) {
        setFavoriteArtisanIds((result.favorites ?? []).map(item => item.artisan_id));
      }
    } catch (cause) {
      if (isStaleSessionRequest(cause) || requestId !== loadRequestRef.current) return;
      setError(cause instanceof Error ? cause.message : "تعذر تحميل المفضّلة");
    }
  }

  async function toggleFavorite(artisanId: string) {
    const lifecycleVersion = lifecycleVersionRef.current;
    const isFavorite = favoriteArtisanIds.includes(artisanId);

    setBusy(true);
    setError("");

    try {
      await api(`/api/v1/customers/me/favorites/${artisanId}`, {
        method: isFavorite ? "DELETE" : "POST",
        body: isFavorite ? undefined : "{}",
      });

      if (lifecycleVersion === lifecycleVersionRef.current) await loadFavorites();
    } catch (cause) {
      if (!isStaleSessionRequest(cause) && lifecycleVersion === lifecycleVersionRef.current) {
        setError(cause instanceof Error ? cause.message : "تعذر تحديث المفضّلة");
      }
    } finally {
      if (lifecycleVersion === lifecycleVersionRef.current) setBusy(false);
    }
  }

  function clearFavorites() {
    lifecycleVersionRef.current += 1;
    loadRequestRef.current += 1;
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
