import { useEffect, useRef, useState } from "react";
import { api, isStaleSessionRequest } from "@amal/ui";
import type { Notification } from "./types";

/** Owns the customer's notification list and unread counter. */
export function useCustomerNotifications(onError: (message: string) => void) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const loadRequestRef = useRef(0);
  const readRequestsRef = useRef(new Set<string>());
  const notificationsRef = useRef(notifications);
  useEffect(() => {
    notificationsRef.current = notifications;
  }, [notifications]);

  async function loadNotifications() {
    const requestId = ++loadRequestRef.current;
    try {
      const [result, count] = await Promise.all([
        api<{ notifications: Notification[] }>("/api/v1/notifications"),
        api<{ count: number }>("/api/v1/notifications/unread-count"),
      ]);
      if (requestId !== loadRequestRef.current) return;
      notificationsRef.current = result.notifications ?? [];
      setNotifications(notificationsRef.current);
      setUnreadNotificationCount(count.count ?? 0);
    } catch (error) {
      if (isStaleSessionRequest(error) || requestId !== loadRequestRef.current) return;
      onError(error instanceof Error ? error.message : "تعذر تحميل الإشعارات");
    }
  }

  async function markNotificationRead(id: string) {
    if (readRequestsRef.current.has(id)) return;
    readRequestsRef.current.add(id);
    try {
      await api(`/api/v1/notifications/${id}/read`, { method: "PATCH" });
      const current = notificationsRef.current;
      const wasUnread = current.some((notification) => notification.id === id && !notification.read_at);
      const updated = current.map((notification) =>
        notification.id === id ? { ...notification, read_at: Date.now() } : notification
      );
      notificationsRef.current = updated;
      setNotifications(updated);
      if (wasUnread) setUnreadNotificationCount((count) => Math.max(0, count - 1));
    } catch (error) {
      if (!isStaleSessionRequest(error)) {
        onError(error instanceof Error ? error.message : "تعذر تحديث الإشعار");
      }
    } finally {
      readRequestsRef.current.delete(id);
    }
  }

  function clearNotifications() {
    loadRequestRef.current += 1;
    notificationsRef.current = [];
    setNotifications([]);
    setUnreadNotificationCount(0);
  }

  return { notifications, unreadNotificationCount, setNotifications, setUnreadNotificationCount, loadNotifications, markNotificationRead, clearNotifications };
}
