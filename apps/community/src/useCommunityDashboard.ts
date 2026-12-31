import { useCallback, useEffect, useRef, useState } from "react";
import { isStaleSessionRequest, restoreSession, runAction, type AmalSession } from "@amal/ui";
import { CORE_URL, communityRequest as request, type Post } from "./communityApi";
import { useCommunityComments } from "./useCommunityComments";
import { useCommunityModeration } from "./useCommunityModeration";
import { useCommunityNotifications } from "./useCommunityNotifications";

export function useCommunityDashboard() {
  const [session, setSession] = useState<AmalSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [posts, setPosts] = useState<Post[]>([]);
  const [body, setBody] = useState("");
  const [kind, setKind] = useState("post");
  const [media, setMedia] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cursor, setCursor] = useState<string | null>(null);
  const cursorRef = useRef<string | null>(null);
  const feedRequestVersion = useRef(0);
  const mountedRef = useRef(false);
  const sessionTokenRef = useRef<string | null>(null);
  const sessionVersionRef = useRef(0);
  const autoLoadKeyRef = useRef<string | null>(null);
  const [reporting, setReporting] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState("محتوى غير مناسب");
  const [filter, setFilter] = useState("all");

  const signIn = useCallback(() => {
    const target = window.location.href;
    window.location.assign(CORE_URL + "?returnTo=" + encodeURIComponent(target));
  }, []);

  const load = useCallback(async (current: AmalSession, reset = true) => {
    if (!mountedRef.current) return;
    const requestVersion = ++feedRequestVersion.current;
    if (reset) {
      cursorRef.current = null;
      setCursor(null);
    }
    setError("");
    try {
      const query = new URLSearchParams({
        limit: "15",
        ...(reset ? {} : cursorRef.current ? { cursor: cursorRef.current } : {}),
        ...(filter !== "all" ? { kind: filter } : {}),
      });
      const result = await request<{ items: Post[]; nextCursor: string | null }>(
        "/api/v1/community/feed?" + query,
        current.accessToken,
      );
      if (!mountedRef.current || requestVersion !== feedRequestVersion.current) return;
      setPosts(old => reset ? result.items : [...old, ...result.items]);
      cursorRef.current = result.nextCursor;
      setCursor(result.nextCursor);
    } catch (cause) {
      if (!mountedRef.current || requestVersion !== feedRequestVersion.current || isStaleSessionRequest(cause)) return;
      setError(cause instanceof Error ? cause.message : "تعذر تحميل المنشورات");
    }
  }, [filter]);

  const notifications = useCommunityNotifications({ session, setError });
  const moderation = useCommunityModeration({ session, setError, setPosts });
  const reloadFeed = useCallback(() => session ? load(session, true) : Promise.resolve(), [session, load]);
  const comments = useCommunityComments({
    session,
    reloadFeed,
    refreshNotifications: notifications.loadNotifications,
    setError,
  });

  useEffect(() => {
    let live = true;
    mountedRef.current = true;
    restoreSession().then(current => {
      if (!live) return;
      if (!current) {
        signIn();
        return;
      }
      setSession(current);
    }).catch(cause => {
      if (live) {
        console.warn(
          "AMAL Community session restoration failed:",
          cause instanceof Error ? cause.name : "UnknownError",
        );
        setError("انتهت الجلسة. أعد تسجيل الدخول من بوابة أمال.");
      }
    }).finally(() => {
      if (live) setLoading(false);
    });
    return () => {
      live = false;
      mountedRef.current = false;
      feedRequestVersion.current += 1;
    };
  }, [signIn]);

  useEffect(() => {
    const nextToken = session?.accessToken ?? null;
    if (sessionTokenRef.current !== nextToken) {
      sessionTokenRef.current = nextToken;
      sessionVersionRef.current += 1;
      feedRequestVersion.current += 1;
      cursorRef.current = null;
      setCursor(null);
      setPosts([]);
    }
    if (!session) {
      autoLoadKeyRef.current = null;
      return;
    }
    const autoLoadKey = `${session.accessToken}:${filter}`;
    if (autoLoadKeyRef.current === autoLoadKey) return;
    autoLoadKeyRef.current = autoLoadKey;
    void load(session, true);
    void notifications.loadNotifications();
    if (session.user.roles?.some(role => ["admin", "super_admin"].includes(role))) {
      void moderation.loadReports();
    }
  }, [session, filter, load, notifications.loadNotifications, moderation.loadReports]);

  async function publish(event: React.FormEvent) {
    event.preventDefault();
    if (!mountedRef.current || !session || !body.trim()) return;
    const currentSession = session;
    const sessionVersion = sessionVersionRef.current;
    const urls = media.split("\n").map(value => value.trim()).filter(Boolean);
    await runAction(() => request("/api/v1/community/posts", currentSession.accessToken, {
      method: "POST",
      body: JSON.stringify({ body: body.trim(), kind, mediaUrls: urls }),
    }), {
      fallbackError: "تعذر نشر المنشور",
      shouldUpdate: () => mountedRef.current && sessionVersion === sessionVersionRef.current && sessionTokenRef.current === currentSession.accessToken,
      setBusy,
      setError,
      onSuccess: async () => {
        if (!mountedRef.current || sessionVersion !== sessionVersionRef.current) return;
        setBody("");
        setMedia("");
        await load(currentSession, true);
      },
    });
  }

  async function like(post: Post) {
    if (!mountedRef.current || !session) return;
    const currentSession = session;
    const sessionVersion = sessionVersionRef.current;
    await runAction(() => request<{ liked: boolean; likeCount: number }>(
      `/api/v1/community/posts/${post.id}/like`,
      currentSession.accessToken,
      { method: "POST" },
    ), {
      fallbackError: "تعذر تسجيل التفاعل",
      shouldUpdate: () => mountedRef.current && sessionVersion === sessionVersionRef.current && sessionTokenRef.current === currentSession.accessToken,
      setError,
      onSuccess: result => setPosts(items => items.map(item =>
        item.id === post.id ? { ...item, liked: result.liked, like_count: result.likeCount } : item,
      )),
    });
  }

  async function report(event: React.FormEvent) {
    event.preventDefault();
    if (!mountedRef.current || !session || !reporting) return;
    const currentSession = session;
    const sessionVersion = sessionVersionRef.current;
    const postId = reporting;
    await runAction(() => request(
      `/api/v1/community/posts/${postId}/reports`,
      currentSession.accessToken,
      { method: "POST", body: JSON.stringify({ reason: reportReason }) },
    ), {
      fallbackError: "تعذر إرسال البلاغ",
      shouldUpdate: () => mountedRef.current && sessionVersion === sessionVersionRef.current && sessionTokenRef.current === currentSession.accessToken,
      setError,
      onSuccess: () => { if (mountedRef.current && sessionVersion === sessionVersionRef.current) setReporting(null); },
    });
  }

  return {
    session,
    loading,
    posts,
    body,
    kind,
    media,
    busy,
    error,
    cursor,
    ...comments,
    ...notifications,
    ...moderation,
    reporting,
    reportReason,
    filter,
    signIn,
    setBody,
    setKind,
    setMedia,
    setReporting,
    setReportReason,
    setFilter,
    load: (current: AmalSession, reset = true) => load(current, reset),
    publish,
    like,
    report,
  };
}
