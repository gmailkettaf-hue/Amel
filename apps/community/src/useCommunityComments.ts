import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { isStaleSessionRequest, type AmalSession } from "@amal/ui";
import { communityRequest as request, type CommunityComment } from "./communityApi";

type UseCommunityCommentsOptions = {
  session: AmalSession | null;
  reloadFeed: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  setError: Dispatch<SetStateAction<string>>;
};

export function useCommunityComments({
  session,
  reloadFeed,
  refreshNotifications,
  setError,
}: UseCommunityCommentsOptions) {
  const [activeComments, setActiveComments] = useState<string | null>(null);
  const [comments, setComments] = useState<CommunityComment[]>([]);
  const [replyTo, setReplyTo] = useState<CommunityComment | null>(null);
  const [commentBody, setCommentBody] = useState("");
  const activePostId = useRef<string | null>(null);
  const requestVersion = useRef(0);
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestVersion.current += 1;
      activePostId.current = null;
    };
  }, []);

  const loadComments = useCallback(async (postId: string) => {
    if (!mountedRef.current || !session || activePostId.current !== postId) return;
    const version = ++requestVersion.current;
    try {
      const result = await request<{ items: CommunityComment[] }>(
        `/api/v1/community/posts/${postId}/comments`,
        session.accessToken,
      );
      if (mountedRef.current && requestVersion.current === version && activePostId.current === postId) {
        setComments(result.items);
      }
    } catch (cause) {
      if (isStaleSessionRequest(cause)) return;
      if (mountedRef.current && requestVersion.current === version && activePostId.current === postId) {
        setError(cause instanceof Error ? cause.message : "تعذر تحميل التعليقات");
      }
    }
  }, [session, setError]);

  const showComments = useCallback(async (postId: string) => {
    if (!mountedRef.current) return;
    if (activePostId.current === postId) {
      activePostId.current = null;
      requestVersion.current += 1;
      setActiveComments(null);
      setComments([]);
      setReplyTo(null);
      return;
    }
    activePostId.current = postId;
    requestVersion.current += 1;
    setActiveComments(postId);
    setComments([]);
    setReplyTo(null);
    await loadComments(postId);
  }, [loadComments]);

  const addComment = useCallback(async (event: React.FormEvent) => {
    event.preventDefault();
    const postId = activePostId.current;
    const body = commentBody.trim();
    if (!mountedRef.current || !session || !postId || !body) return;
    try {
      await request(
        `/api/v1/community/posts/${postId}/comments`,
        session.accessToken,
        {
          method: "POST",
          body: JSON.stringify({ body, ...(replyTo ? { replyToId: replyTo.id } : {}) }),
        },
      );
      if (!mountedRef.current) return;
      if (activePostId.current === postId) {
        setCommentBody("");
        setReplyTo(null);
        await loadComments(postId);
      }
      if (!mountedRef.current) return;
      await reloadFeed();
      if (mountedRef.current) await refreshNotifications();
    } catch (cause) {
      if (!mountedRef.current || isStaleSessionRequest(cause)) return;
      setError(cause instanceof Error ? cause.message : "تعذر إضافة التعليق");
    }
  }, [session, commentBody, replyTo, loadComments, reloadFeed, refreshNotifications, setError]);

  return {
    activeComments,
    comments,
    replyTo,
    commentBody,
    setReplyTo,
    setCommentBody,
    showComments,
    addComment,
  };
}
