import { useEffect, useRef, useState } from "react";
import {
  api,
  isStaleSessionRequest,
  logout,
  restoreSession,
  type AmalSession,
} from "@amal/ui";
import { categoryPhotoPosition } from "./categoryPhotoPosition";
import { useCustomerConversations } from "./useCustomerConversations";
import { useCustomerFavorites } from "./useCustomerFavorites";
import { useCustomerNotifications } from "./useCustomerNotifications";
import { useCustomerProfile } from "./useCustomerProfile";
import { useCustomerRequestDraft } from "./useCustomerRequestDraft";
import { useCustomerSearch } from "./useCustomerSearch";
import { useCustomerServiceActions } from "./useCustomerServiceActions";
import type { Category, RequestRow, Review, Service, View } from "./types";

/** Coordinates customer features and exposes the dashboard's stable state/action API. */
export function useCustomerDashboard() {
  const requestsLoadRef = useRef(0);
  const [session, setSession] = useState<AmalSession | null>(null);
  const [view, setView] = useState<View>("home");
  const [categories, setCategories] = useState<Category[]>([]);
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewRatings, setReviewRatings] = useState<Record<string, string>>({});
  const [reviewComments, setReviewComments] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const requestDraft = useCustomerRequestDraft(session?.user.id);
  const {
    categoryId,
    requestTitle,
    requestDescription,
    requestCommune,
    setCategoryId,
    setRequestTitle,
    setRequestDescription,
    setRequestCommune,
  } = requestDraft;

  const notifications = useCustomerNotifications(setError);
  const conversations = useCustomerConversations({
    onError: setError,
    setBusy,
    setView,
  });
  const profile = useCustomerProfile({ setBusy, setError, setNotice });
  const searchState = useCustomerSearch({ setBusy, setError });
  const favorites = useCustomerFavorites({ setBusy, setError });

  async function loadRequests() {
    const requestId = ++requestsLoadRef.current;
    setRequestsLoading(true);

    try {
      const [requestResult, serviceResult, reviewResult] = await Promise.all([
        api<{ requests: RequestRow[] }>("/api/v1/requests/me"),
        api<{ services: Service[] }>("/api/v1/services/me"),
        api<{ reviews: Review[] }>("/api/v1/reviews/me"),
      ]);

      if (requestId !== requestsLoadRef.current) return;

      const currentRequests = requestResult.requests ?? [];
      setRequests(currentRequests);
      setServices(serviceResult.services ?? []);
      setReviews(reviewResult.reviews ?? []);

      void conversations.loadConversations();
      void notifications.loadNotifications();
      void profile.loadAddresses();
      void profile.loadProfile();
      void favorites.loadFavorites();

      for (const request of currentRequests) {
        void serviceActions.loadQuotes(request.id);
      }
    } catch (cause) {
      if (isStaleSessionRequest(cause)) return;
      if (requestId === requestsLoadRef.current) {
        setError(cause instanceof Error ? cause.message : "تعذر تحميل طلباتك");
      }
    } finally {
      if (requestId === requestsLoadRef.current) setRequestsLoading(false);
    }
  }

  const serviceActions = useCustomerServiceActions({
    categoryId,
    requestTitle,
    requestDescription,
    requestCommune,
    reviewRatings,
    reviewComments,
    setCategoryId,
    setRequestTitle,
    setRequestDescription,
    setRequestCommune,
    setBusy,
    setError,
    setNotice,
    setView,
    loadRequests,
  });

  useEffect(() => {
    let active = true;

    void restoreSession()
      .then(async restored => {
        if (!active || !restored) return;

        if (restored.user.roles.includes("customer")) {
          setSession(restored);
          void loadRequests();
        } else {
          await logout();
        }
      })
      .catch(cause => {
        if (active && !isStaleSessionRequest(cause)) {
          setError(cause instanceof Error ? cause.message : "تعذر استعادة الجلسة. أعد المحاولة.");
        }
      })
      .finally(() => {
        if (!active) return;

        void api<{ categories: Category[] }>("/api/v1/catalog/categories")
          .then(result => {
            if (active) setCategories(result.categories ?? []);
          })
          .catch(cause => {
            if (active && !isStaleSessionRequest(cause)) {
              setError(cause instanceof Error ? cause.message : "تعذر تحميل التخصصات");
            }
          });
      });

    return () => {
      active = false;
    };
  }, []);

  async function signOut() {
    requestsLoadRef.current += 1;
    setRequestsLoading(false);
    profile.invalidateRequests();
    conversations.invalidateConversationRequests();
    searchState.invalidateSearch();
    serviceActions.resetQuotes();

    await logout();

    setSession(null);
    setBusy(false);
    setError("");
    setRequests([]);
    setReviewRatings({});
    setReviewComments({});
    searchState.setItems([]);
    searchState.setQuery("");
    searchState.setCommune("");
    searchState.setSearchCategoryId("");
    searchState.setDirectoryCategoryId("");
    searchState.setHasSearched(false);
    profile.reset();
    favorites.clearFavorites();
    notifications.clearNotifications();
    conversations.clearConversationState();
    setServices([]);
    setReviews([]);
    setNotice("تم تسجيل الخروج.");
    setView("home");
  }

  function go(next: View) {
    setView(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const isCustomer = Boolean(session?.user.roles.includes("customer"));

  return {
    session,
    view,
    categories,
    categoryId,
    items: searchState.items,
    requests,
    quotes: serviceActions.quotes,
    services,
    reviews,
    reviewRatings,
    reviewComments,
    notifications: notifications.notifications,
    unreadNotificationCount: notifications.unreadNotificationCount,
    addresses: profile.addresses,
    preferredLanguage: profile.preferredLanguage,
    customerBio: profile.customerBio,
    addressLabel: profile.addressLabel,
    addressCommune: profile.addressCommune,
    addressLine: profile.addressLine,
    conversations: conversations.conversations,
    hiddenConversations: conversations.hiddenConversations,
    showHiddenConversations: conversations.showHiddenConversations,
    favoriteArtisanIds: favorites.favoriteArtisanIds,
    messages: conversations.messages,
    activeConversation: conversations.activeConversation,
    messageBody: conversations.messageBody,
    query: searchState.query,
    commune: searchState.commune,
    searchCategoryId: searchState.searchCategoryId,
    directoryCategoryId: searchState.directoryCategoryId,
    hasSearched: searchState.hasSearched,
    requestTitle,
    requestDescription,
    requestCommune,
    requestDraftOwner: requestDraft.requestDraftOwner,
    busy,
    requestsLoading,
    error,
    notice,
    setSession,
    setView,
    setCategories,
    setCategoryId,
    setItems: searchState.setItems,
    setRequests,
    setQuotes: serviceActions.setQuotes,
    setServices,
    setReviews,
    setReviewRatings,
    setReviewComments,
    setNotifications: notifications.setNotifications,
    setUnreadNotificationCount: notifications.setUnreadNotificationCount,
    setAddresses: profile.setAddresses,
    setPreferredLanguage: profile.setPreferredLanguage,
    setCustomerBio: profile.setCustomerBio,
    setAddressLabel: profile.setAddressLabel,
    setAddressCommune: profile.setAddressCommune,
    setAddressLine: profile.setAddressLine,
    setConversations: conversations.setConversations,
    setHiddenConversations: conversations.setHiddenConversations,
    setShowHiddenConversations: conversations.setShowHiddenConversations,
    setFavoriteArtisanIds: favorites.setFavoriteArtisanIds,
    setMessages: conversations.setMessages,
    setActiveConversation: conversations.setActiveConversation,
    setMessageBody: conversations.setMessageBody,
    setQuery: searchState.setQuery,
    setCommune: searchState.setCommune,
    setSearchCategoryId: searchState.setSearchCategoryId,
    setDirectoryCategoryId: searchState.setDirectoryCategoryId,
    setHasSearched: searchState.setHasSearched,
    setRequestTitle,
    setRequestDescription,
    setRequestCommune,
    setRequestDraftOwner: requestDraft.setRequestDraftOwner,
    setBusy,
    setRequestsLoading,
    setError,
    setNotice,
    messageDraftVersionRef: conversations.messageDraftVersionRef,
    loadRequests,
    loadProfile: profile.loadProfile,
    loadAddresses: profile.loadAddresses,
    loadNotifications: notifications.loadNotifications,
    saveCustomerProfile: profile.saveCustomerProfile,
    createAddress: profile.createAddress,
    setDefaultAddress: profile.setDefaultAddress,
    deleteAddress: profile.deleteAddress,
    markNotificationRead: notifications.markNotificationRead,
    loadConversations: conversations.loadConversations,
    loadFavorites: favorites.loadFavorites,
    toggleFavorite: favorites.toggleFavorite,
    loadHiddenConversations: conversations.loadHiddenConversations,
    hideConversation: conversations.hideConversation,
    restoreConversation: conversations.restoreConversation,
    toggleHiddenConversationView: conversations.toggleHiddenConversationView,
    startConversation: conversations.startConversation,
    openConversation: conversations.openConversation,
    sendMessage: conversations.sendMessage,
    loadQuotes: serviceActions.loadQuotes,
    completeService: serviceActions.completeService,
    submitReview: serviceActions.submitReview,
    decide: serviceActions.decide,
    search: searchState.search,
    searchByCategory: searchState.searchByCategory,
    createRequest: serviceActions.createRequest,
    signOut,
    go,
    categoryPhotoPosition,
    isCustomer,
  };
}

export type CustomerDashboardState = ReturnType<typeof useCustomerDashboard>;
