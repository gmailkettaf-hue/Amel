import { useRef, useState, type FormEvent } from "react";
import { api, isStaleSessionRequest, type AmalSession } from "@amal/ui";
import type { Reel, ReelComment } from "./types";

export function useReelsComments(
  session: AmalSession | null,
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

  async function loadComments(id: string) {
    const requestId = ++commentsRequestRef.current;
    setCommentsLoading(true);
    setCommentsLoadFailed(false);
    setComments([]);
    try {
      const result = await api<{ comments: ReelComment[] }>(`/api/v1/reels/${id}/comments`);
      if (requestId === commentsRequestRef.current) setComments(result.comments);
    } catch (cause) {
      if (isStaleSessionRequest(cause)) return;
      if (requestId === commentsRequestRef.current) {
        setCommentsLoadFailed(true);
        setError(cause instanceof Error ? cause.message : "تعذر تحميل التعليقات");
      }
    } finally {
      if (requestId === commentsRequestRef.current) setCommentsLoading(false);
    }
  }

  async function openComments(id: string) {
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
    if (!session) { setShowLogin(true); return; }
    const targetReelId = active;
    const actionVersion = sessionActionRef.current;
    const requestVersion = commentsRequestRef.current;
    const commentToSend = body.trim();
    if (!targetReelId || !commentToSend) return;
    try {
      await api(`/api/v1/reels/${targetReelId}/comments`, {
        method: "POST",
        body: JSON.stringify({ body: commentToSend }),
      });
      if (actionVersion !== sessionActionRef.current) return;
      if (requestVersion === commentsRequestRef.current) {
        setBody(current => current === body ? "" : current);
        await loadComments(targetReelId);
      }
      await loadFeed();
    } catch (cause) {
      if (!isStaleSessionRequest(cause) &&
          actionVersion === sessionActionRef.current &&
          requestVersion === commentsRequestRef.current) {
        setError(cause instanceof Error ? cause.message : "تعذر نشر التعليق");
      }
    }
  }

  return {
    comments, setComments, commentsLoading, setCommentsLoading,
    commentsLoadFailed, setCommentsLoadFailed, commentsRequestRef,
    active, setActive, body, setBody, loadComments, openComments, comment,
  };
}
