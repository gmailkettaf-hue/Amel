import { useRef, useState } from "react";
import { api, isStaleSessionRequest } from "@amal/ui";
import type { Notification } from "./types";

type NotificationOptions = {
  setError: (message: string) => void;
};

export function useArtisanNotifications({ setError }: NotificationOptions) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const pendingReadsRef = useRef(new Set<string>());

  async function markNotificationRead(id: string) {
    const notification = notifications.find((item) => item.id === id);
    if (!notification || notification.read_at || pendingReadsRef.current.has(id)) {
      return;
    }

    pendingReadsRef.current.add(id);
    try {
      await api(`/api/v1/notifications/${id}/read`, { method: "PATCH" });
      setNotifications((rows) =>
        rows.map((item) =>
          item.id === id && !item.read_at
            ? { ...item, read_at: Date.now() }
            : item,
        ),
      );
      setUnreadNotificationCount((count) => Math.max(0, count - 1));
    } catch (error) {
      if (isStaleSessionRequest(error)) return;
      setError(error instanceof Error ? error.message : "تعذر تحديث الإشعار");
    } finally {
      pendingReadsRef.current.delete(id);
    }
  }

  function reset() {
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
