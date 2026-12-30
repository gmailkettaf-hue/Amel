import { useCallback, useRef, useState, type Dispatch, type SetStateAction } from "react";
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

  const loadNotifications = useCallback(async () => {
    if (!session) return;
    try {
      const result = await request<{ items: Notice[]; unread: number }>(
        "/api/v1/community/notifications",
        session.accessToken,
      );
      setNotifications(result.items);
      setUnread(result.unread);
    } catch {
      // Notifications must not block the feed.
    }
  }, [session]);

  const markNotice = useCallback(async (notice: Notice) => {
    if (!session || notice.read_at || pendingReads.current.has(notice.id)) return;
    pendingReads.current.add(notice.id);
    try {
      await request(
        `/api/v1/community/notifications/${notice.id}/read`,
        session.accessToken,
        { method: "PATCH" },
      );
      setNotifications(items =>
        items.map(item => item.id === notice.id ? { ...item, read_at: Date.now() } : item),
      );
      setUnread(value => Math.max(0, value - 1));
    } catch (cause) {
      if (isStaleSessionRequest(cause)) return;
      setError(cause instanceof Error ? cause.message : "تعذر تحديث الإشعار");
    } finally {
      pendingReads.current.delete(notice.id);
    }
  }, [session, setError]);

  const readAll = useCallback(async () => {
    if (!session) return;
    try {
      await request(
        "/api/v1/community/notifications/read-all",
        session.accessToken,
        { method: "POST" },
      );
      setNotifications(items => items.map(item => ({ ...item, read_at: item.read_at ?? Date.now() })));
      setUnread(0);
      pendingReads.current.clear();
    } catch (cause) {
      if (isStaleSessionRequest(cause)) return;
      setError(cause instanceof Error ? cause.message : "تعذر تحديث الإشعارات");
    }
  }, [session, setError]);

  return { notifications, unread, loadNotifications, markNotice, readAll };
}
