import { useRef, useState } from "react";
import { api, isStaleSessionRequest, type AmalSession } from "@amal/ui";
import type { Reel } from "./types";

export function useReelsEngagement(
  session: AmalSession | null,
  sessionActionRef: { current: number },
  setShowLogin: (show: boolean) => void,
  setError: (message: string) => void,
  setFeed: (update: (items: Reel[]) => Reel[]) => void,
) {
  const followingRequestRef = useRef(0);
  const [likedReels, setLikedReels] = useState<Record<string, boolean>>({});
  const [followedPublishers, setFollowedPublishers] = useState<Record<string, boolean>>({});

  async function loadFollowing() {
    const requestId = ++followingRequestRef.current;
    try {
      const result = await api<{ items: Array<{ publisher_type: string; publisher_id: string }> }>("/api/v1/reels/following");
      if (requestId !== followingRequestRef.current) return;
      const following: Record<string, boolean> = {};
      for (const item of result.items) following[`${item.publisher_type}:${item.publisher_id}`] = true;
      setFollowedPublishers(following);
    } catch (cause) {
      if (isStaleSessionRequest(cause)) return;
      if (requestId === followingRequestRef.current) setFollowedPublishers({});
    }
  }

  async function like(id: string) {
    if (!session) { setShowLogin(true); return; }
    const actionVersion = sessionActionRef.current;
    const currentlyLiked = Boolean(likedReels[id]);
    try {
      if (currentlyLiked) {
        const result = await api<{ changed: boolean }>(`/api/v1/reels/${id}/like`, { method: "DELETE" });
        if (actionVersion !== sessionActionRef.current) return;
        setLikedReels(current => ({ ...current, [id]: false }));
        if (result.changed) {
          setFeed(items => items.map(item => item.reel_id === id
            ? { ...item, like_count: Math.max(0, item.like_count - 1) }
            : item));
        }
      } else {
        const result = await api<{ liked: boolean; changed: boolean }>(`/api/v1/reels/${id}/like`, { method: "POST" });
        if (actionVersion !== sessionActionRef.current) return;
        setLikedReels(current => ({ ...current, [id]: result.liked }));
        if (result.changed) {
          setFeed(items => items.map(item => item.reel_id === id
            ? { ...item, like_count: item.like_count + 1 }
            : item));
        }
      }
    } catch (cause) {
      if (!isStaleSessionRequest(cause) && actionVersion === sessionActionRef.current) {
        setError(cause instanceof Error ? cause.message : "تعذر تسجيل الإعجاب");
      }
    }
  }

  async function toggleFollow(type: string, publisherId: string) {
    if (!session) { setShowLogin(true); return; }
    const actionVersion = sessionActionRef.current;
    const key = `${type}:${publisherId}`;
    const currentlyFollowing = Boolean(followedPublishers[key]);
    try {
      const result = await api<{ following: boolean }>(`/api/v1/reels/follow/${type}/${publisherId}`, {
        method: currentlyFollowing ? "DELETE" : "POST",
      });
      if (actionVersion !== sessionActionRef.current) return;
      setFollowedPublishers(current => ({ ...current, [key]: result.following }));
    } catch (cause) {
      if (!isStaleSessionRequest(cause) && actionVersion === sessionActionRef.current) {
        setError(cause instanceof Error ? cause.message : "تعذر تحديث المتابعة");
      }
    }
  }

  return {
    likedReels, setLikedReels, followedPublishers, setFollowedPublishers,
    followingRequestRef, loadFollowing, like, toggleFollow,
  };
}
