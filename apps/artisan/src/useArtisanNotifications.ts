import { useEffect, useRef, useState } from "react";
import { api, isStaleSessionRequest } from "@amal/ui";
import type { Notification } from "./types";

type NotificationOptions = {
  setError: (message: string) => void;
};

export function useArtisanNotifications({ setError }: NotificationOptions) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const notificationsRef = useRef(notifications);
  notificationsRef.current = notifications;
  const pendingReadsRef = useRef(new Set<string>());
  const lifecycleVersionRef = useRef(0);
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      lifecycleVersionRef.current += 1;
      pendingReadsRef.current.clear();
    };
  }, []);

  async function markNotificationRead(id: string) {
    const notification = notifications.find((item) => item.id === id);
    if (!mountedRef.current || !notification || notification.read_at || pendingReadsRef.current.has(`${lifecycleVersionRef.current}:${id}`)) {
      return;
    }

    const lifecycleVersion = lifecycleVersionRef.current;
    const pendingKey = `${lifecycleVersion}:${id}`;
    pendingReadsRef.current.add(pendingKey);
    try {
      await api(`/api/v1/notifications/${id}/read`, { method: "PATCH" });
      if (lifecycleVersion !== lifecycleVersionRef.current) return;
      const wasUnread = notificationsRef.current.some(
        (item) => item.id === id && !item.read_at,
      );
      setNotifications((rows) =>
        rows.map((item) =>
          item.id === id && !item.read_at
            ? { ...item, read_at: Date.now() }
            : item,
        ),
      );
      if (wasUnread) {
        setUnreadNotificationCount((count) => Math.max(0, count - 1));
      }
    } catch (error) {
      if (!mountedRef.current || lifecycleVersion !== lifecycleVersionRef.current || isStaleSessionRequest(error)) return;
      setError(error instanceof Error ? error.message : "تعذر تحديث الإشعار");
    } finally {
      if (mountedRef.current && lifecycleVersion === lifecycleVersionRef.current) {
        pendingReadsRef.current.delete(pendingKey);
      }
    }
  }

  function reset() {
    if (!mountedRef.current) return;
    lifecycleVersionRef.current += 1;
    pendingReadsRef.current.clear();
    setNotifications([]);
    setUnreadNotificationCount(0);
  }

  return {
    notifications,
    unreadNotificationCount,
    setNotifications,
    setUnreadNotificationCount,
    markNotificationRead,
    reset,
  };
}
