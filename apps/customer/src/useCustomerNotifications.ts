import { useEffect, useRef, useState } from "react";
import { api, isStaleSessionRequest } from "@amal/ui";
import type { Notification } from "./types";

/** Owns the customer's notification list and unread counter. */
export function useCustomerNotifications(onError: (message: string) => void) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const loadRequestRef = useRef(0);
  const readRequestsRef = useRef(new Set<string>());
  const lifecycleVersionRef = useRef(0);
  const notificationsRef = useRef(notifications);
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      loadRequestRef.current += 1;
      lifecycleVersionRef.current += 1;
      readRequestsRef.current.clear();
    };
  }, []);
  useEffect(() => {
    notificationsRef.current = notifications;
  }, [notifications]);

  async function loadNotifications() {
    if (!mountedRef.current) return;
    const requestId = ++loadRequestRef.current;
    try {
      const [result, count] = await Promise.all([
        api<{ notifications: Notification[] }>("/api/v1/notifications"),
        api<{ count: number }>("/api/v1/notifications/unread-count"),
      ]);
      if (!mountedRef.current || requestId !== loadRequestRef.current) return;
      notificationsRef.current = result.notifications ?? [];
      setNotifications(notificationsRef.current);
      setUnreadNotificationCount(count.count ?? 0);
    } catch (error) {
      if (!mountedRef.current || isStaleSessionRequest(error) || requestId !== loadRequestRef.current) return;
      onError(error instanceof Error ? error.message : "تعذر تحميل الإشعارات");
    }
  }

  async function markNotificationRead(id: string) {
    if (!mountedRef.current) return;
    const lifecycleVersion = lifecycleVersionRef.current;
    const pendingKey = `${lifecycleVersion}:${id}`;
    if (readRequestsRef.current.has(pendingKey)) return;
    readRequestsRef.current.add(pendingKey);
    try {
      await api(`/api/v1/notifications/${id}/read`, { method: "PATCH" });
      if (!mountedRef.current || lifecycleVersion !== lifecycleVersionRef.current) return;
      const current = notificationsRef.current;
      const wasUnread = current.some((notification) => notification.id === id && !notification.read_at);
      const updated = current.map((notification) =>
        notification.id === id ? { ...notification, read_at: Date.now() } : notification
      );
      notificationsRef.current = updated;
      setNotifications(updated);
      if (wasUnread) setUnreadNotificationCount((count) => Math.max(0, count - 1));
    } catch (error) {
      if (mountedRef.current && lifecycleVersion === lifecycleVersionRef.current && !isStaleSessionRequest(error)) {
        onError(error instanceof Error ? error.message : "تعذر تحديث الإشعار");
      }
    } finally {
      readRequestsRef.current.delete(pendingKey);
    }
  }

  function clearNotifications() {
    lifecycleVersionRef.current += 1;
    readRequestsRef.current.clear();
    loadRequestRef.current += 1;
    notificationsRef.current = [];
    setNotifications([]);
    setUnreadNotificationCount(0);
  }

  return { notifications, unreadNotificationCount, setNotifications, setUnreadNotificationCount, loadNotifications, markNotificationRead, clearNotifications };
}
