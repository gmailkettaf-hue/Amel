import { useCallback, useEffect, useRef, useState } from "react";
import { isStaleSessionRequest, restoreSession, type AmalSession } from "@amal/ui";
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
  const [reporting, setReporting] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState("محتوى غير مناسب");
  const [filter, setFilter] = useState("all");

  const signIn = useCallback(() => {
    const target = window.location.href;
    window.location.assign(CORE_URL + "?returnTo=" + encodeURIComponent(target));
  }, []);

  const load = useCallback(async (current: AmalSession, reset = true) => {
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
      if (requestVersion !== feedRequestVersion.current) return;
      setPosts(old => reset ? result.items : [...old, ...result.items]);
      cursorRef.current = result.nextCursor;
      setCursor(result.nextCursor);
    } catch (cause) {
      if (requestVersion !== feedRequestVersion.current || isStaleSessionRequest(cause)) return;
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
    restoreSession().then(current => {
      if (!live) return;
      if (!current) {
        signIn();
        return;
      }
      setSession(current);
    }).catch(() => {
      if (live) setError("انتهت الجلسة. أعد تسجيل الدخول من بوابة أمال.");
    }).finally(() => {
      if (live) setLoading(false);
    });
    return () => { live = false; };
  }, [signIn]);

  useEffect(() => {
    if (!session) return;
    void load(session, true);
    void notifications.loadNotifications();
    if (session.user.roles?.some(role => ["admin", "super_admin"].includes(role))) {
      void moderation.loadReports();
    }
  }, [session, filter, load, notifications.loadNotifications, moderation.loadReports]);

  async function publish(event: React.FormEvent) {
    event.preventDefault();
    if (!session || !body.trim()) return;
    setBusy(true);
    setError("");
    try {
      const urls = media.split("\n").map(value => value.trim()).filter(Boolean);
      await request("/api/v1/community/posts", session.accessToken, {
        method: "POST",
        body: JSON.stringify({ body: body.trim(), kind, mediaUrls: urls }),
      });
      setBody("");
      setMedia("");
      await load(session, true);
    } catch (cause) {
      if (isStaleSessionRequest(cause)) return;
      setError(cause instanceof Error ? cause.message : "تعذر نشر المنشور");
    } finally {
      setBusy(false);
    }
  }

  async function like(post: Post) {
    if (!session) return;
    try {
      const result = await request<{ liked: boolean; likeCount: number }>(
        `/api/v1/community/posts/${post.id}/like`,
        session.accessToken,
        { method: "POST" },
      );
      setPosts(items => items.map(item =>
        item.id === post.id ? { ...item, liked: result.liked, like_count: result.likeCount } : item,
      ));
    } catch (cause) {
      if (isStaleSessionRequest(cause)) return;
      setError(cause instanceof Error ? cause.message : "تعذر تسجيل التفاعل");
    }
  }

  async function report(event: React.FormEvent) {
    event.preventDefault();
    if (!session || !reporting) return;
    try {
      await request(
        `/api/v1/community/posts/${reporting}/reports`,
        session.accessToken,
        { method: "POST", body: JSON.stringify({ reason: reportReason }) },
      );
      setReporting(null);
    } catch (cause) {
      if (isStaleSessionRequest(cause)) return;
      setError(cause instanceof Error ? cause.message : "تعذر إرسال البلاغ");
    }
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
