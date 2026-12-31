import { logout, type AmalSession } from "@amal/ui";
import type { RequestRow, Review, Service, View } from "./types";
import type { useCustomerConversations } from "./useCustomerConversations";
import type { useCustomerFavorites } from "./useCustomerFavorites";
import type { useCustomerNotifications } from "./useCustomerNotifications";
import type { useCustomerProfile } from "./useCustomerProfile";
import type { useCustomerSearch } from "./useCustomerSearch";
import type { useCustomerServiceActions } from "./useCustomerServiceActions";

type CustomerSignOutActions = {
  requestsLoadRef: { current: number };
  isMounted: () => boolean;
  setRequestsLoading: (loading: boolean) => void;
  profile: Pick<ReturnType<typeof useCustomerProfile>, "invalidateRequests" | "reset">;
  conversations: Pick<ReturnType<typeof useCustomerConversations>, "invalidateConversationRequests" | "clearConversationState">;
  searchState: Pick<ReturnType<typeof useCustomerSearch>, "invalidateSearch" | "setItems" | "setQuery" | "setCommune" | "setSearchCategoryId" | "setDirectoryCategoryId" | "setHasSearched">;
  serviceActions: Pick<ReturnType<typeof useCustomerServiceActions>, "resetQuotes">;
  favorites: Pick<ReturnType<typeof useCustomerFavorites>, "clearFavorites">;
  notifications: Pick<ReturnType<typeof useCustomerNotifications>, "clearNotifications">;
  setReviewRatings: (ratings: Record<string, string>) => void;
  setReviewComments: (comments: Record<string, string>) => void;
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
    if (!actions.isMounted()) return;
    actions.requestsLoadRef.current += 1;
    actions.setRequestsLoading(false);
    actions.profile.invalidateRequests();
    actions.conversations.invalidateConversationRequests();
    actions.searchState.invalidateSearch();
    actions.serviceActions.resetQuotes();
    actions.favorites.clearFavorites();
    actions.notifications.clearNotifications();

    await logout();
    if (!actions.isMounted()) return;

    actions.setSession(null);
    actions.setBusy(false);
    actions.setError("");
    actions.setRequests([]);
    actions.setReviewRatings({});
    actions.setReviewComments({});
    actions.searchState.setItems([]);
    actions.searchState.setQuery("");
    actions.searchState.setCommune("");
    actions.searchState.setSearchCategoryId("");
    actions.searchState.setDirectoryCategoryId("");
    actions.searchState.setHasSearched(false);
    actions.profile.reset();
    actions.conversations.clearConversationState();
    actions.setServices([]);
    actions.setReviews([]);
    actions.setNotice("تم تسجيل الخروج.");
    actions.setView("home");
  };
}
