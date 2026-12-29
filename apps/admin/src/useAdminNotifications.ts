import { useRef, useState } from "react";
import { api, isStaleSessionRequest } from "@amal/ui";
import type { Notification } from "./types";

type AdminNotificationsOptions = {
  setError: (message: string) => void;
};

/** Owns admin notification state and read-state mutations. */
export function useAdminNotifications({ setError }: AdminNotificationsOptions) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const generationRef = useRef(0);

  function clearNotifications() {
    generationRef.current += 1;
    setNotifications([]);
  }

  async function markNotificationRead(id: string) {
    const generation = generationRef.current;
    try {
      await api(`/api/v1/notifications/${id}/read`, { method: "PATCH" });
      if (generation !== generationRef.current) return;
      setNotifications(rows => rows.map(notification =>
        notification.id === id ? { ...notification, read_at: Date.now() } : notification,
      ));
    } catch (error) {
      if (generation !== generationRef.current || isStaleSessionRequest(error)) return;
      setError(error instanceof Error ? error.message : "تعذر تحديث الإشعار");
    }
  }

  return { notifications, setNotifications, clearNotifications, markNotificationRead };
}
