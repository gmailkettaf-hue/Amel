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
  const sessionTokenRef = useRef(session?.accessToken ?? null);
  const sessionVersionRef = useRef(0);
  const pendingPostsRef = useRef(new Set<string>());

  useEffect(() => {
    if (sessionTokenRef.current === (session?.accessToken ?? null)) return;
    sessionTokenRef.current = session?.accessToken ?? null;
    sessionVersionRef.current += 1;
    requestVersion.current += 1;
    activePostId.current = null;
    setActiveComments(null);
    setComments([]);
    setReplyTo(null);
    setCommentBody("");
    pendingPostsRef.current.clear();
  }, [session?.accessToken]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestVersion.current += 1;
      activePostId.current = null;
      pendingPostsRef.current.clear();
    };
  }, []);

  const loadComments = useCallback(async (postId: string) => {
    if (!mountedRef.current || !session || activePostId.current !== postId) return;
    const version = ++requestVersion.current;
    const sessionToken = session.accessToken;
    const sessionVersion = sessionVersionRef.current;
    try {
      const result = await request<{ items: CommunityComment[] }>(
        `/api/v1/community/posts/${postId}/comments`,
        session.accessToken,
      );
      if (mountedRef.current && requestVersion.current === version && activePostId.current === postId && sessionTokenRef.current === sessionToken && sessionVersionRef.current === sessionVersion) {
        setComments(result.items);
      }
    } catch (cause) {
      if (isStaleSessionRequest(cause)) return;
      if (mountedRef.current && requestVersion.current === version && activePostId.current === postId && sessionTokenRef.current === sessionToken && sessionVersionRef.current === sessionVersion) {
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
    const sessionToken = session.accessToken;
    const sessionVersion = sessionVersionRef.current;
    const pendingKey = `${sessionVersion}:${postId}`;
    if (pendingPostsRef.current.has(pendingKey)) return;
    pendingPostsRef.current.add(pendingKey);
    try {
      await request(
        `/api/v1/community/posts/${postId}/comments`,
        session.accessToken,
        {
          method: "POST",
          body: JSON.stringify({ body, ...(replyTo ? { replyToId: replyTo.id } : {}) }),
        },
      );
      if (!mountedRef.current || sessionTokenRef.current !== sessionToken || sessionVersion !== sessionVersionRef.current) return;
      if (activePostId.current === postId) {
        setCommentBody("");
        setReplyTo(null);
        await loadComments(postId);
      }
      if (!mountedRef.current || sessionTokenRef.current !== sessionToken || sessionVersion !== sessionVersionRef.current) return;
      await reloadFeed();
      if (mountedRef.current && sessionTokenRef.current === sessionToken && sessionVersion === sessionVersionRef.current) await refreshNotifications();
    } catch (cause) {
      if (!mountedRef.current || sessionTokenRef.current !== sessionToken || sessionVersion !== sessionVersionRef.current || isStaleSessionRequest(cause)) return;
      setError(cause instanceof Error ? cause.message : "تعذر إضافة التعليق");
    } finally {
      pendingPostsRef.current.delete(pendingKey);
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
