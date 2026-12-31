import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, isStaleSessionRequest, runAction, type AmalSession } from "@amal/ui";
import type { ReelComment } from "./types";

export function useReelsComments(
  session: AmalSession | null,
  sessionLoading: boolean,
  sessionActionRef: { current: number },
  setShowLogin: (show: boolean) => void,
  setError: (message: string) => void,
  loadFeed: () => Promise<void>,
) {
  const [comments, setComments] = useState<ReelComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsLoadFailed, setCommentsLoadFailed] = useState(false);
  const commentsRequestRef = useRef(0);
  const [active, setActive] = useState("");
  const [body, setBody] = useState("");
  const mountedRef = useRef(false);
  const pendingCommentsRef = useRef(new Set<string>());

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      commentsRequestRef.current += 1;
      pendingCommentsRef.current.clear();
    };
  }, []);

  async function loadComments(id: string) {
    if (!mountedRef.current) return;
    const requestId = ++commentsRequestRef.current;
    setCommentsLoading(true);
    setCommentsLoadFailed(false);
    setComments([]);
    try {
      const result = await api<{ comments: ReelComment[] }>(`/api/v1/reels/${id}/comments`);
      if (mountedRef.current && requestId === commentsRequestRef.current) setComments(result.comments);
    } catch (cause) {
      if (isStaleSessionRequest(cause)) return;
      if (mountedRef.current && requestId === commentsRequestRef.current) {
        setCommentsLoadFailed(true);
        setError(cause instanceof Error ? cause.message : "تعذر تحميل التعليقات");
      }
    } finally {
      if (mountedRef.current && requestId === commentsRequestRef.current) setCommentsLoading(false);
    }
  }

  async function openComments(id: string) {
    if (!mountedRef.current) return;
    if (active === id) {
      commentsRequestRef.current += 1;
      setCommentsLoading(false);
      setActive("");
      return;
    }
    setActive(id);
    await loadComments(id);
  }

  async function comment(event: FormEvent) {
    event.preventDefault();
    if (!mountedRef.current) return;
    if (!session) { if (!sessionLoading) setShowLogin(true); return; }
    const targetReelId = active;
    const actionVersion = sessionActionRef.current;
    const requestVersion = commentsRequestRef.current;
    const commentToSend = body.trim();
    if (!targetReelId || !commentToSend) return;
    const pendingKey = `${actionVersion}:${targetReelId}`;
    if (pendingCommentsRef.current.has(pendingKey)) return;
    pendingCommentsRef.current.add(pendingKey);

    try {
      await runAction(() => api(`/api/v1/reels/${targetReelId}/comments`, {
      method: "POST",
      body: JSON.stringify({ body: commentToSend }),
    }), {
      fallbackError: "تعذر نشر التعليق",
      setError,
      shouldUpdate: () => mountedRef.current && actionVersion === sessionActionRef.current &&
        requestVersion === commentsRequestRef.current,
      onSuccess: async () => {
        if (requestVersion === commentsRequestRef.current) {
          setBody(current => current === body ? "" : current);
          await loadComments(targetReelId);
        }
        if (mountedRef.current) await loadFeed();
      },
      });
    } finally {
      pendingCommentsRef.current.delete(pendingKey);
    }
  }

  return {
    comments, setComments, commentsLoading, setCommentsLoading,
    commentsLoadFailed, setCommentsLoadFailed, commentsRequestRef,
    active, setActive, body, setBody, loadComments, openComments, comment,
  };
}
