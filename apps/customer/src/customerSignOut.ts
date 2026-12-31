import { logout, type AmalSession } from "@amal/ui";
import type { RequestRow, Review, Service, View } from "./types";

type CustomerSignOutActions = {
  invalidateRequests: () => void;
  clearFeatureState: () => void;
  setSession: (session: AmalSession | null) => void;
  setBusy: (busy: boolean) => void;
  setError: (message: string) => void;
  setRequests: (requests: RequestRow[]) => void;
  setServices: (services: Service[]) => void;
  setReviews: (reviews: Review[]) => void;
  setNotice: (notice: string) => void;
  setView: (view: View) => void;
};

/** Ends the customer session and clears all customer-owned in-memory state. */
export function createCustomerSignOut(actions: CustomerSignOutActions) {
  return async function signOut(): Promise<void> {
    actions.invalidateRequests();
    await logout();
    actions.clearFeatureState();
    actions.setSession(null);
    actions.setBusy(false);
    actions.setError("");
    actions.setRequests([]);
    actions.setServices([]);
    actions.setReviews([]);
    actions.setNotice("تم تسجيل الخروج.");
    actions.setView("home");
  };
}
