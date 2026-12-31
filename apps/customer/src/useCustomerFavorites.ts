import { useRef, useState } from "react";
import { api, isStaleSessionRequest } from "@amal/ui";

type FavoriteActions = {
  setBusy: (busy: boolean) => void;
  setError: (message: string) => void;
};

export function useCustomerFavorites({ setBusy, setError }: FavoriteActions) {
  const requestVersionRef = useRef(0);
  const [favoriteArtisanIds, setFavoriteArtisanIds] = useState<string[]>([]);

  async function loadFavorites() {
    const requestVersion = ++requestVersionRef.current;

    try {
      const result = await api<{ favorites: Array<{ artisan_id: string }> }>(
        "/api/v1/customers/me/favorites",
      );

      if (requestVersion === requestVersionRef.current) {
        setFavoriteArtisanIds((result.favorites ?? []).map(item => item.artisan_id));
      }
    } catch (cause) {
      if (isStaleSessionRequest(cause) || requestVersion !== requestVersionRef.current) return;
      setError(cause instanceof Error ? cause.message : "تعذر تحميل المفضّلة");
    }
  }

  async function toggleFavorite(artisanId: string) {
    const requestVersion = requestVersionRef.current;
    const isFavorite = favoriteArtisanIds.includes(artisanId);

    setBusy(true);
    setError("");

    try {
      await api(`/api/v1/customers/me/favorites/${artisanId}`, {
        method: isFavorite ? "DELETE" : "POST",
        body: isFavorite ? undefined : "{}",
      });

      if (requestVersion === requestVersionRef.current) await loadFavorites();
    } catch (cause) {
      if (!isStaleSessionRequest(cause) && requestVersion === requestVersionRef.current) {
        setError(cause instanceof Error ? cause.message : "تعذر تحديث المفضّلة");
      }
    } finally {
      if (requestVersion === requestVersionRef.current) setBusy(false);
    }
  }

  function clearFavorites() {
    requestVersionRef.current += 1;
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
