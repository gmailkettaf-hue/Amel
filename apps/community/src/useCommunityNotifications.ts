import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { isStaleSessionRequest, type AmalSession } from "@amal/ui";
import { communityRequest as request, type Notice } from "./communityApi";

type UseCommunityNotificationsOptions = {
  session: AmalSession | null;
  setError: Dispatch<SetStateAction<string>>;
};

export function useCommunityNotifications({ session, setError }: UseCommunityNotificationsOptions) {
  const [notifications, setNotifications] = useState<Notice[]>([]);
  const [unread, setUnread] = useState(0);
  const pendingReads = useRef(new Set<string>());
  const mountedRef = useRef(false);
  const loadVersionRef = useRef(0);
  const sessionTokenRef = useRef(session?.accessToken ?? null);
  const sessionVersionRef = useRef(0);
  const mutationVersionRef = useRef(0);
  const readAllPendingRef = useRef(false);
  const readAllRequestRef = useRef(0);
  useEffect(() => {
    if (sessionTokenRef.current === (session?.accessToken ?? null)) return;
    sessionTokenRef.current = session?.accessToken ?? null;
    sessionVersionRef.current += 1;
    loadVersionRef.current += 1;
    mutationVersionRef.current += 1;
    readAllRequestRef.current += 1;
    readAllPendingRef.current = false;
    pendingReads.current.clear();
    setNotifications([]);
    setUnread(0);
  }, [session?.accessToken]);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      loadVersionRef.current += 1;
      pendingReads.current.clear();
    };
  }, []);

  const loadNotifications = useCallback(async () => {
    if (!mountedRef.current || !session) return;
    const requestVersion = ++loadVersionRef.current;
    const sessionToken = session.accessToken;
    try {
      const result = await request<{ items: Notice[]; unread: number }>(
        "/api/v1/community/notifications",
        session.accessToken,
      );
      if (!mountedRef.current || requestVersion !== loadVersionRef.current || sessionTokenRef.current !== sessionToken) return;
      setNotifications(result.items);
      setUnread(result.unread);
    } catch {
      // Notifications must not block the feed.
    }
  }, [session]);

  const markNotice = useCallback(async (notice: Notice) => {
    if (!mountedRef.current || !session || notice.read_at) return;
    const sessionToken = session.accessToken;
    const sessionVersion = sessionVersionRef.current;
    const pendingKey = `${sessionVersion}:${notice.id}`;
    if (pendingReads.current.has(pendingKey)) return;
    pendingReads.current.add(pendingKey);
    const mutationVersion = mutationVersionRef.current;
    try {
      await request(
        `/api/v1/community/notifications/${notice.id}/read`,
        session.accessToken,
        { method: "PATCH" },
      );
      if (!mountedRef.current || sessionTokenRef.current !== sessionToken || sessionVersion !== sessionVersionRef.current || mutationVersion !== mutationVersionRef.current) return;
      setNotifications(items =>
        items.map(item => item.id === notice.id ? { ...item, read_at: Date.now() } : item),
      );
      setUnread(value => Math.max(0, value - 1));
    } catch (cause) {
      if (!mountedRef.current || sessionTokenRef.current !== sessionToken || mutationVersion !== mutationVersionRef.current || isStaleSessionRequest(cause)) return;
      setError(cause instanceof Error ? cause.message : "تعذر تحديث الإشعار");
    } finally {
      pendingReads.current.delete(pendingKey);
    }
  }, [session, setError]);

  const readAll = useCallback(async () => {
    if (!mountedRef.current || !session || readAllPendingRef.current) return;
    readAllPendingRef.current = true;
    const requestId = ++readAllRequestRef.current;
    const sessionToken = session.accessToken;
    const mutationVersion = ++mutationVersionRef.current;
    try {
      await request(
        "/api/v1/community/notifications/read-all",
        session.accessToken,
        { method: "POST" },
      );
      if (!mountedRef.current || sessionTokenRef.current !== sessionToken || mutationVersion !== mutationVersionRef.current) return;
      setNotifications(items => items.map(item => ({ ...item, read_at: item.read_at ?? Date.now() })));
      setUnread(0);
    } catch (cause) {
      if (!mountedRef.current || sessionTokenRef.current !== sessionToken || requestId !== readAllRequestRef.current || mutationVersion !== mutationVersionRef.current || isStaleSessionRequest(cause)) return;
      setError(cause instanceof Error ? cause.message : "تعذر تحديث الإشعارات");
    } finally {
      if (requestId === readAllRequestRef.current) readAllPendingRef.current = false;
    }
  }, [session, setError]);

  return { notifications, unread, loadNotifications, markNotice, readAll };
}
