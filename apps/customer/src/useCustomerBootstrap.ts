import { useEffect, useRef } from "react";
import { api, isStaleSessionRequest, logout, restoreSession, type AmalSession } from "@amal/ui";
import type { Category } from "./types";

type BootstrapActions = {
  loadRequests: () => Promise<void> | void;
  setCategories: (categories: Category[]) => void;
  setError: (message: string) => void;
  setSession: (session: AmalSession | null) => void;
};

/** Restores the customer session and loads the public catalogue once per mount. */
export function useCustomerBootstrap(actions: BootstrapActions): void {
  const actionsRef = useRef(actions);

  useEffect(() => {
    actionsRef.current = actions;
  }, [actions]);

  useEffect(() => {
    let active = true;

    void restoreSession()
      .then(async restored => {
        if (!active || !restored) return;

        if (restored.user.roles.includes("customer")) {
          actionsRef.current.setSession(restored);
          void actionsRef.current.loadRequests();
        } else {
          await logout();
        }
      })
      .catch(cause => {
        if (active && !isStaleSessionRequest(cause)) {
          actionsRef.current.setError(
            cause instanceof Error ? cause.message : "تعذر استعادة الجلسة. أعد المحاولة.",
          );
        }
      })
      .finally(() => {
        if (!active) return;

        void api<{ categories: Category[] }>("/api/v1/catalog/categories")
          .then(result => {
            if (active) actionsRef.current.setCategories(result.categories ?? []);
          })
          .catch(cause => {
            if (active && !isStaleSessionRequest(cause)) {
              actionsRef.current.setError(
                cause instanceof Error ? cause.message : "تعذر تحميل التخصصات",
              );
            }
          });
      });

    return () => {
      active = false;
    };
  }, []);
}
