import { useEffect, useRef, useState } from "react";
import { isStaleSessionRequest, restoreSession, type AmalSession } from "@amal/ui";
import { useReelsComments } from "./useReelsComments";
import { useReelsEngagement } from "./useReelsEngagement";
import { useReelsFeed } from "./useReelsFeed";
import { useReelsLibrary } from "./useReelsLibrary";

/** Composes focused Reels hooks while preserving the dashboard's public state contract. */
export function useReelsDashboard() {
  const [session, setSession] = useState<AmalSession | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [error, setError] = useState("");
  const [showLogin, setShowLogin] = useState(false);
  const [tab, setTab] = useState<"feed" | "library">("feed");
  const sessionActionRef = useRef(0);
  const loginDialogRef = useRef<HTMLElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const feed = useReelsFeed(session, setError);
  const engagement = useReelsEngagement(
    session, sessionLoading, sessionActionRef, setShowLogin, setError, feed.setFeed,
  );
  const comments = useReelsComments(
    session, sessionLoading, sessionActionRef, setShowLogin, setError, feed.loadFeed,
  );
  const library = useReelsLibrary(session, sessionLoading, sessionActionRef, setShowLogin, setError);

  useEffect(() => {
    if (!showLogin) return;
    previousFocusRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const dialog = loginDialogRef.current;
    const focusable = dialog?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
    );
    focusable?.[0]?.focus();

    function handleDialogKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setShowLogin(false);
        return;
      }
      if (event.key !== "Tab" || !dialog) return;
      const elements = Array.from(dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      ));
      if (!elements.length) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleDialogKeyDown);
    return () => {
      document.removeEventListener("keydown", handleDialogKeyDown);
      document.body.style.overflow = previousBodyOverflow;
      if (previousFocusRef.current?.isConnected) previousFocusRef.current.focus();
      previousFocusRef.current = null;
    };
  }, [showLogin]);

  useEffect(() => {
    let active = true;
    void feed.loadFeed();
    void restoreSession()
      .then(current => {
        if (!active || !current) return;
        setSession(current);
        void engagement.loadFollowing();
      })
      .catch(cause => {
        if (active && !isStaleSessionRequest(cause)) {
          setError(cause instanceof Error ? cause.message : "تعذر استعادة الجلسة. أعد المحاولة.");
        }
      })
      .finally(() => {
        if (active) setSessionLoading(false);
      });
    return () => {
      active = false;
      feed.feedRequestRef.current += 1;
      feed.paginationCursorRef.current = null;
      sessionActionRef.current += 1;
      engagement.followingRequestRef.current += 1;
      comments.commentsRequestRef.current += 1;
      library.libraryRequestRef.current += 1;
    };
  }, []);

  const canPublish = Boolean(
    session?.user.roles.some(role => ["artisan", "admin", "super_admin"].includes(role)),
  );

  return {
    session,
    sessionLoading,
    setSession,
    ...feed,
    ...engagement,
    ...comments,
    ...library,
    error,
    setError,
    showLogin,
    setShowLogin,
    loginDialogRef,
    previousFocusRef,
    tab,
    setTab,
    sessionActionRef,
    canPublish,
  };
}
