import { useRef, useState } from "react";
import { api, isStaleSessionRequest, type AmalSession } from "@amal/ui";
import type { Reel } from "./types";

export function useReelsFeed(
  session: AmalSession | null,
  setError: (message: string) => void,
) {
  const [feed, setFeed] = useState<Reel[]>([]);
  const [feedLoading, setFeedLoading] = useState(true);
  const [feedLoadFailed, setFeedLoadFailed] = useState(false);
  const feedRequestRef = useRef(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const paginationCursorRef = useRef<string | null>(null);
  const viewedReels = useRef(new Set<string>());

  async function loadFeed(cursor?: string) {
    const requestId = cursor ? feedRequestRef.current : ++feedRequestRef.current;
    if (!cursor) setFeedLoading(true);
    try {
      const query = new URLSearchParams({ limit: "20", ...(cursor ? { cursor } : {}) });
      const result = await api<{ items: Reel[]; nextCursor: string | null }>(`/api/v1/reels/feed?${query.toString()}`);
      if (requestId !== feedRequestRef.current) return;
      setFeed(current => cursor ? [...current, ...result.items] : result.items);
      setNextCursor(result.nextCursor);
      if (!cursor) setFeedLoadFailed(false);
      setError("");
    } catch (cause) {
      if (isStaleSessionRequest(cause) || requestId !== feedRequestRef.current) return;
      if (!cursor) setFeedLoadFailed(true);
      setError(cause instanceof Error ? cause.message : "تعذر تحميل الموجز");
    } finally {
      if (!cursor && requestId === feedRequestRef.current) setFeedLoading(false);
    }
  }

  async function loadMoreFeed(): Promise<void> {
    if (!nextCursor || paginationCursorRef.current === nextCursor) return;
    const cursor = nextCursor;
    paginationCursorRef.current = cursor;
    setLoadingMore(true);
    try {
      await loadFeed(cursor);
    } finally {
      if (paginationCursorRef.current === cursor) {
        paginationCursorRef.current = null;
        setLoadingMore(false);
      }
    }
  }

  function recordReelView(reelId: string): void {
    if (!session || viewedReels.current.has(reelId)) return;
    viewedReels.current.add(reelId);
    void api<{ recorded: boolean }>(`/api/v1/reels/${reelId}/view`, { method: "POST" })
      .then(result => {
        if (result.recorded) {
          setFeed(items => items.map(item => item.reel_id === reelId
            ? { ...item, view_count: item.view_count + 1 }
            : item));
        }
      })
      .catch(error => {
        viewedReels.current.delete(reelId);
        console.warn(
          "AMAL Reel view tracking failed:",
          error instanceof Error ? error.name : "UnknownError",
        );
      });
  }

  return {
    feed, setFeed, feedLoading, setFeedLoading, feedLoadFailed, setFeedLoadFailed,
    feedRequestRef, nextCursor, setNextCursor, loadingMore, setLoadingMore,
    paginationCursorRef, viewedReels, loadFeed, loadMoreFeed, recordReelView,
  };
}
