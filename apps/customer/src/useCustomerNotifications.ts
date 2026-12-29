import { useRef, useState } from "react";
import { api, isStaleSessionRequest } from "@amal/ui";
import type { Notification } from "./types";

/** Owns the customer's notification list and unread counter. */
export function useCustomerNotifications(onError: (message: string) => void) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const loadRequestRef = useRef(0);

  async function loadNotifications() {
    const requestId = ++loadRequestRef.current;
    try {
      const [result, count] = await Promise.all([
        api<{ notifications: Notification[] }>("/api/v1/notifications"),
        api<{ count: number }>("/api/v1/notifications/unread-count"),
      ]);
      if (requestId !== loadRequestRef.current) return;
      setNotifications(result.notifications ?? []);
      setUnreadNotificationCount(count.count ?? 0);
    } catch (error) {
      if (isStaleSessionRequest(error) || requestId !== loadRequestRef.current) return;
      onError(error instanceof Error ? error.message : "تعذر تحميل الإشعارات");
    }
  }

  async function markNotificationRead(id: string) {
    try {
      await api(`/api/v1/notifications/${id}/read`, { method: "PATCH" });
      const wasUnread = notifications.some((notification) => notification.id === id && !notification.read_at);
      setNotifications((rows) => rows.map((notification) =>
        notification.id === id ? { ...notification, read_at: Date.now() } : notification
      ));
      if (wasUnread) setUnreadNotificationCount((count) => Math.max(0, count - 1));
    } catch (error) {
      if (isStaleSessionRequest(error)) return;
      onError(error instanceof Error ? error.message : "تعذر تحديث الإشعار");
    }
  }

  function clearNotifications() {
    loadRequestRef.current += 1;
    setNotifications([]);
    setUnreadNotificationCount(0);
  }

  return { notifications, unreadNotificationCount, setNotifications, setUnreadNotificationCount, loadNotifications, markNotificationRead, clearNotifications };
}
