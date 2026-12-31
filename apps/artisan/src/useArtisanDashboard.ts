import { useEffect, useRef, useState } from "react";
import { api, isStaleSessionRequest, logout, restoreSession, type AmalSession } from "@amal/ui";
import type { Profile, Offering, Category, RequestRow, Service, PortfolioItem, Conversation, Notification } from "./types";
import { useArtisanMutations } from "./useArtisanMutations";
import { useArtisanMessaging } from "./useArtisanMessaging";
import { useArtisanNotifications } from "./useArtisanNotifications";

/** Coordinates artisan workspace data and composes focused communication hooks. */
export function useArtisanDashboard() {
  const [view, setView] = useState<"home" | "portfolio" | "messages" | "requests" | "notifications" | "profile">("home");
  const [session, setSession] = useState<AmalSession | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [offerings, setOfferings] = useState<Offering[]>([]);
  const [portfolio, setPortfolio] = useState<PortfolioItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [categoryId, setCategoryId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priceMin, setPriceMin] = useState("");
  const [priceMax, setPriceMax] = useState("");
  const [requestCommuneFilter, setRequestCommuneFilter] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [commune, setCommune] = useState("");
  const [bio, setBio] = useState("");
  const [years, setYears] = useState("0");
  const [quoteAmount, setQuoteAmount] = useState<Record<string, string>>({});
  const [quoteDays, setQuoteDays] = useState<Record<string, string>>({});
  const [quoteText, setQuoteText] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const loadRequestRef = useRef(0);
  const mountedRef = useRef(false);
  const messaging = useArtisanMessaging({ load, setBusy, setError });
  const notifications = useArtisanNotifications({ setError });

  const go = (next: typeof view) => {
    setView(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const vc = (target: typeof view) => view === target ? "" : " app-view-hidden";

  async function load() {
    if (!mountedRef.current) return;
    const requestId = ++loadRequestRef.current;
    setBusy(true);
    setError("");
    try {
      const [
        nextProfile,
        offeringsResult,
        categoriesResult,
        requestsResult,
        servicesResult,
        conversationsResult,
        notificationsResult,
        unreadResult,
        portfolioResult,
      ] = await Promise.all([
        api<Profile>("/api/v1/artisans/me"),
        api<{ offerings: Offering[] }>("/api/v1/artisans/me/offerings"),
        api<{ categories: Category[] }>("/api/v1/catalog/categories"),
        api<{ requests: RequestRow[] }>("/api/v1/requests/open"),
        api<{ services: Service[] }>("/api/v1/services/me"),
        api<{ conversations: Conversation[] }>("/api/v1/conversations"),
        api<{ notifications: Notification[] }>("/api/v1/notifications"),
        api<{ count: number }>("/api/v1/notifications/unread-count"),
        api<{ items: PortfolioItem[] }>("/api/v1/artisans/me/portfolio"),
      ]);

      if (!mountedRef.current || requestId !== loadRequestRef.current) return;
      setProfile(nextProfile);
      setOfferings(offeringsResult.offerings);
      setPortfolio(portfolioResult.items ?? []);
      setCategories(categoriesResult.categories);
      setRequests(requestsResult.requests);
      setServices(servicesResult.services);
      messaging.setConversations(conversationsResult.conversations);
      notifications.setNotifications(notificationsResult.notifications);
      notifications.setUnreadNotificationCount(unreadResult.count);
      setCategoryId((current) => current || categoriesResult.categories[0]?.id || "");
      setDisplayName(nextProfile.displayName ?? "");
      setBio(nextProfile.bio ?? "");
      setCommune(nextProfile.commune);
      setYears(String(nextProfile.yearsExperience ?? 0));
    } catch (cause) {
      if (!mountedRef.current || isStaleSessionRequest(cause)) return;
      if (requestId === loadRequestRef.current) {
        setError(cause instanceof Error ? cause.message : "تعذر تحميل البيانات");
      }
    } finally {
      if (mountedRef.current && requestId === loadRequestRef.current) setBusy(false);
    }
  }

  useEffect(() => {
    let active = true;
    mountedRef.current = true;
    void restoreSession()
      .then(async (restoredSession) => {
        if (!active || !restoredSession) return;
        if (restoredSession.user.roles.includes("artisan")) {
          setSession(restoredSession);
          void load();
        } else {
          await logout();
        }
      })
      .catch((cause) => {
        if (active && !isStaleSessionRequest(cause)) {
          setError(cause instanceof Error ? cause.message : "تعذر استعادة الجلسة. أعد المحاولة.");
        }
      });
    return () => {
      active = false;
      mountedRef.current = false;
      loadRequestRef.current += 1;
    };
  }, []);

  const mutations = useArtisanMutations({
    profile, displayName, bio, commune, years, categoryId, title, description,
    priceMin, priceMax, quoteAmount, quoteDays, quoteText,
    setBusy, setError, setNotice, setProfile, setTitle, setDescription,
    setPriceMin, setPriceMax, setRequests, load,
  });

  async function signOut() {
    if (!mountedRef.current) return;
    loadRequestRef.current += 1;
    mutations.invalidatePendingActions();
    messaging.reset();
    notifications.reset();
    await logout();
    if (!mountedRef.current) return;
    setSession(null);
    setBusy(false);
    setError("");
    setNotice("");
    setProfile(null);
    setOfferings([]);
    setPortfolio([]);
    setCategories([]);
    setRequests([]);
    setServices([]);
    setDisplayName("");
    setBio("");
    setCommune("");
    setYears("0");
    setTitle("");
    setDescription("");
    setPriceMin("");
    setPriceMax("");
    setRequestCommuneFilter("");
    setQuoteAmount({});
    setQuoteDays({});
    setQuoteText({});
  }

  return {
    view, session,
    notifications: notifications.notifications,
    unreadNotificationCount: notifications.unreadNotificationCount,
    conversations: messaging.conversations,
    messages: messaging.messages,
    activeConversation: messaging.activeConversation,
    messageBody: messaging.messageBody,
    profile, offerings, portfolio, categories, requests, services,
    categoryId, title, description, priceMin, priceMax, requestCommuneFilter,
    displayName, commune, bio, years, quoteAmount, quoteDays, quoteText,
    error, notice, busy,
    setView, setSession,
    setNotifications: notifications.setNotifications,
    setUnreadNotificationCount: notifications.setUnreadNotificationCount,
    setConversations: messaging.setConversations,
    setMessages: messaging.setMessages,
    setActiveConversation: messaging.setActiveConversation,
    setMessageBody: messaging.setMessageBody,
    setProfile, setOfferings, setPortfolio, setCategories, setRequests, setServices,
    setCategoryId, setTitle, setDescription, setPriceMin, setPriceMax,
    setRequestCommuneFilter, setDisplayName, setCommune, setBio, setYears,
    setQuoteAmount, setQuoteDays, setQuoteText, setError, setNotice, setBusy,
    messageDraftVersionRef: messaging.messageDraftVersionRef,
    load,
    markNotificationRead: notifications.markNotificationRead,
    openConversation: messaging.openConversation,
    sendMessage: messaging.sendMessage,
    signOut,
    submitForReview: mutations.submitForReview,
    save: mutations.save,
    toggleAvailability: mutations.toggleAvailability,
    add: mutations.add,
    remove: mutations.remove,
    updateService: mutations.updateService,
    updatePortfolioItem: mutations.updatePortfolioItem,
    deletePortfolioItem: mutations.deletePortfolioItem,
    submitQuote: mutations.submitQuote,
    go, vc,
  };
}

export type ArtisanDashboardState = ReturnType<typeof useArtisanDashboard>;
