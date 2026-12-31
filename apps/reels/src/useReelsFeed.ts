import { useEffect, useRef, useState } from "react";
import { api, isStaleSessionRequest, type AmalSession } from "@amal/ui";
import type { Reel, SponsoredReelCreative } from "./types";

export function useReelsFeed(
  session: AmalSession | null,
  setError: (message: string) => void,
) {
  const [feed, setFeed] = useState<Reel[]>([]);
  const [sponsoredAds, setSponsoredAds] = useState<SponsoredReelCreative[]>([]);
  const [feedLoading, setFeedLoading] = useState(true);
  const [feedLoadFailed, setFeedLoadFailed] = useState(false);
  const feedRequestRef = useRef(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const paginationCursorRef = useRef<string | null>(null);
  const viewedReels = useRef(new Set<string>());
  const mountedRef = useRef(false);
  const sessionTokenRef = useRef(session?.accessToken ?? null);
  const sessionVersionRef = useRef(0);

  useEffect(() => {
    const nextToken = session?.accessToken ?? null;
    if (sessionTokenRef.current !== nextToken) {
      sessionTokenRef.current = nextToken;
      sessionVersionRef.current += 1;
      feedRequestRef.current += 1;
      paginationCursorRef.current = null;
      viewedReels.current.clear();
      setFeed([]);
      setFeedLoadFailed(false);
      setNextCursor(null);
      setLoadingMore(false);
      setFeedLoading(false);
    }
  }, [session?.accessToken]);

  useEffect(() => {
    mountedRef.current = true;
    const loadSponsoredInventory = () => {
      void api<{ items: SponsoredReelCreative[] }>("/api/v1/advertising/inventory?surface=reels")
        .then(result => {
          if (mountedRef.current) setSponsoredAds(result.items);
        })
        .catch(error => {
          if (mountedRef.current) setSponsoredAds([]);
          console.warn("AMAL Reels sponsored inventory unavailable:", error instanceof Error ? error.name : "UnknownError");
        });
    };
    loadSponsoredInventory();
    // Tracking tokens expire after five minutes; refresh before they become stale.
    const inventoryRefresh = window.setInterval(loadSponsoredInventory, 4 * 60 * 1000);
    return () => {
      window.clearInterval(inventoryRefresh);
      mountedRef.current = false;
      feedRequestRef.current += 1;
      paginationCursorRef.current = null;
      viewedReels.current.clear();
    };
  }, []);

  async function loadFeed(cursor?: string) {
    if (!mountedRef.current) return;
    const requestId = cursor ? feedRequestRef.current : ++feedRequestRef.current;
    const sessionVersion = sessionVersionRef.current;
    if (!cursor) {
      paginationCursorRef.current = null;
      setLoadingMore(false);
      setNextCursor(null);
      setFeedLoading(true);
    }
    try {
      const query = new URLSearchParams({ limit: "20", ...(cursor ? { cursor } : {}) });
      const result = await api<{ items: Reel[]; nextCursor: string | null }>(`/api/v1/reels/feed?${query.toString()}`);
      if (!mountedRef.current || requestId !== feedRequestRef.current || sessionVersion !== sessionVersionRef.current) return;
      setFeed(current => cursor ? [...current, ...result.items] : result.items);
      setNextCursor(result.nextCursor);
      if (!cursor) setFeedLoadFailed(false);
      setError("");
    } catch (cause) {
      if (!mountedRef.current || isStaleSessionRequest(cause) || requestId !== feedRequestRef.current || sessionVersion !== sessionVersionRef.current) return;
      if (!cursor) setFeedLoadFailed(true);
      setError(cause instanceof Error ? cause.message : "تعذر تحميل الموجز");
    } finally {
      if (mountedRef.current && !cursor && requestId === feedRequestRef.current && sessionVersion === sessionVersionRef.current) setFeedLoading(false);
    }
  }

  async function loadMoreFeed(): Promise<void> {
    if (!mountedRef.current || !nextCursor || paginationCursorRef.current === nextCursor) return;
    const cursor = nextCursor;
    paginationCursorRef.current = cursor;
    setLoadingMore(true);
    try {
      await loadFeed(cursor);
    } finally {
      if (mountedRef.current && paginationCursorRef.current === cursor) {
        paginationCursorRef.current = null;
        setLoadingMore(false);
      }
    }
  }

  function recordReelView(reelId: string): void {
    if (!mountedRef.current || !session || viewedReels.current.has(reelId)) return;
    viewedReels.current.add(reelId);
    const sessionToken = session.accessToken;
    const sessionVersion = sessionVersionRef.current;
    void api<{ recorded: boolean }>(`/api/v1/reels/${reelId}/view`, { method: "POST" })
      .then(result => {
        if (mountedRef.current && sessionTokenRef.current === sessionToken && sessionVersionRef.current === sessionVersion && result.recorded) {
          setFeed(items => items.map(item => item.reel_id === reelId
            ? { ...item, view_count: item.view_count + 1 }
            : item));
        }
      })
      .catch(error => {
        if (!mountedRef.current || sessionTokenRef.current !== sessionToken || sessionVersionRef.current !== sessionVersion) return;
        viewedReels.current.delete(reelId);
        console.warn(
          "AMAL Reel view tracking failed:",
          error instanceof Error ? error.name : "UnknownError",
        );
      });
  }

  return {
    feed, setFeed, sponsoredAds, feedLoading, setFeedLoading, feedLoadFailed, setFeedLoadFailed,
    feedRequestRef, nextCursor, setNextCursor, loadingMore, setLoadingMore,
    paginationCursorRef, viewedReels, loadFeed, loadMoreFeed, recordReelView,
  };
}
