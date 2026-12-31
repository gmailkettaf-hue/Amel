import { useEffect, useRef, useState } from "react";
import { api, isStaleSessionRequest, runAction, type AmalSession } from "@amal/ui";
import type { Reel } from "./types";

export function useReelsEngagement(
  session: AmalSession | null,
  sessionLoading: boolean,
  sessionActionRef: { current: number },
  setShowLogin: (show: boolean) => void,
  setError: (message: string) => void,
  setFeed: (update: (items: Reel[]) => Reel[]) => void,
) {
  const followingRequestRef = useRef(0);
  const pendingActionsRef = useRef(new Set<string>());
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      followingRequestRef.current += 1;
      pendingActionsRef.current.clear();
    };
  }, []);

  const [likedReels, setLikedReels] = useState<Record<string, boolean>>({});
  const [followedPublishers, setFollowedPublishers] = useState<Record<string, boolean>>({});

  async function loadFollowing() {
    if (!mountedRef.current) return;
    const requestId = ++followingRequestRef.current;
    try {
      const result = await api<{ items: Array<{ publisher_type: string; publisher_id: string }> }>("/api/v1/reels/following");
      if (!mountedRef.current || requestId !== followingRequestRef.current) return;
      const following: Record<string, boolean> = {};
      for (const item of result.items) following[`${item.publisher_type}:${item.publisher_id}`] = true;
      setFollowedPublishers(following);
    } catch (cause) {
      if (isStaleSessionRequest(cause)) return;
      if (mountedRef.current && requestId === followingRequestRef.current) setFollowedPublishers({});
    }
  }

  async function like(id: string) {
    if (!mountedRef.current) return;
    if (!session) { if (!sessionLoading) setShowLogin(true); return; }
    const actionVersion = sessionActionRef.current;
    const pendingKey = `${actionVersion}:like:${id}`;
    if (pendingActionsRef.current.has(pendingKey)) return;

    pendingActionsRef.current.add(pendingKey);
    const currentlyLiked = Boolean(likedReels[id]);
    try {
      if (currentlyLiked) {
        await runAction(() => api<{ changed: boolean }>(`/api/v1/reels/${id}/like`, { method: "DELETE" }), {
          fallbackError: "تعذر تسجيل الإعجاب",
          setError,
          shouldUpdate: () => mountedRef.current && actionVersion === sessionActionRef.current,
          onSuccess: result => {
            setLikedReels(current => ({ ...current, [id]: false }));
            if (result.changed) {
              setFeed(items => items.map(item => item.reel_id === id
                ? { ...item, like_count: Math.max(0, item.like_count - 1) }
                : item));
            }
          },
        });
      } else {
        await runAction(() => api<{ liked: boolean; changed: boolean }>(`/api/v1/reels/${id}/like`, { method: "POST" }), {
          fallbackError: "تعذر تسجيل الإعجاب",
          setError,
          shouldUpdate: () => mountedRef.current && actionVersion === sessionActionRef.current,
          onSuccess: result => {
            setLikedReels(current => ({ ...current, [id]: result.liked }));
            if (result.changed) {
              setFeed(items => items.map(item => item.reel_id === id
                ? { ...item, like_count: item.like_count + 1 }
                : item));
            }
          },
        });
      }
    } finally {
      pendingActionsRef.current.delete(pendingKey);
    }
  }

  async function toggleFollow(type: string, publisherId: string) {
    if (!mountedRef.current) return;
    if (!session) { setShowLogin(true); return; }
    const key = `${type}:${publisherId}`;
    const actionVersion = sessionActionRef.current;
    const pendingKey = `${actionVersion}:follow:${key}`;
    if (pendingActionsRef.current.has(pendingKey)) return;

    pendingActionsRef.current.add(pendingKey);
    const currentlyFollowing = Boolean(followedPublishers[key]);
    try {
      await runAction(() => api<{ following: boolean }>(`/api/v1/reels/follow/${type}/${publisherId}`, {
        method: currentlyFollowing ? "DELETE" : "POST",
      }), {
        fallbackError: "تعذر تحديث المتابعة",
        setError,
        shouldUpdate: () => mountedRef.current && actionVersion === sessionActionRef.current,
        onSuccess: result => setFollowedPublishers(current => ({ ...current, [key]: result.following })),
      });
    } finally {
      pendingActionsRef.current.delete(pendingKey);
    }
  }

  return {
    likedReels, setLikedReels, followedPublishers, setFollowedPublishers,
    followingRequestRef, loadFollowing, like, toggleFollow,
  };
}
