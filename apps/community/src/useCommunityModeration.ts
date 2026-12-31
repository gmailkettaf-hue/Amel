import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { isStaleSessionRequest, type AmalSession } from "@amal/ui";
import { communityRequest as request, type Post, type Report } from "./communityApi";

type UseCommunityModerationOptions = {
  session: AmalSession | null;
  setError: Dispatch<SetStateAction<string>>;
  setPosts: Dispatch<SetStateAction<Post[]>>;
};

export function useCommunityModeration({ session, setError, setPosts }: UseCommunityModerationOptions) {
  const [reports, setReports] = useState<Report[]>([]);
  const mountedRef = useRef(false);
  const requestVersionRef = useRef(0);
  const sessionTokenRef = useRef(session?.accessToken ?? null);
  const sessionVersionRef = useRef(0);
  const pendingReportsRef = useRef(new Set<string>());
  useEffect(() => {
    if (sessionTokenRef.current === (session?.accessToken ?? null)) return;
    sessionTokenRef.current = session?.accessToken ?? null;
    sessionVersionRef.current += 1;
    requestVersionRef.current += 1;
    setReports([]);
    pendingReportsRef.current.clear();
  }, [session?.accessToken]);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestVersionRef.current += 1;
      pendingReportsRef.current.clear();
    };
  }, []);

  const loadReports = useCallback(async () => {
    if (!mountedRef.current || !session) return;
    const requestVersion = ++requestVersionRef.current;
    const sessionToken = session.accessToken;
    try {
      const result = await request<{ items: Report[] }>(
        "/api/v1/community/admin/reports",
        session.accessToken,
      );
      if (mountedRef.current && requestVersion === requestVersionRef.current && sessionTokenRef.current === sessionToken) setReports(result.items);
    } catch {
      // Non-admin sessions are rejected by the server.
    }
  }, [session]);

  const moderateReport = useCallback(async (
    id: string,
    status: "resolved" | "dismissed",
    postId?: string,
  ) => {
    if (!mountedRef.current || !session) return;
    const sessionToken = session.accessToken;
    const sessionVersion = sessionVersionRef.current;
    const pendingKey = `${sessionVersion}:${id}`;
    if (pendingReportsRef.current.has(pendingKey)) return;
    pendingReportsRef.current.add(pendingKey);
    try {
      if (postId && status === "resolved") {
        await request(
          `/api/v1/community/admin/posts/${postId}`,
          session.accessToken,
          { method: "PATCH", body: JSON.stringify({ status: "hidden" }) },
        );
        if (!mountedRef.current || sessionTokenRef.current !== sessionToken || sessionVersion !== sessionVersionRef.current) return;
      }
      await request(
        `/api/v1/community/admin/reports/${id}`,
        session.accessToken,
        { method: "PATCH", body: JSON.stringify({ status }) },
      );
      if (!mountedRef.current || sessionTokenRef.current !== sessionToken || sessionVersion !== sessionVersionRef.current) return;
      requestVersionRef.current += 1;
      setReports(items => items.filter(item => item.id !== id));
      if (postId && status === "resolved") {
        setPosts(items => items.filter(item => item.id !== postId));
      }
    } catch (cause) {
      if (!mountedRef.current || sessionTokenRef.current !== sessionToken || sessionVersion !== sessionVersionRef.current || isStaleSessionRequest(cause)) return;
      setError(cause instanceof Error ? cause.message : "تعذر تنفيذ إجراء الإشراف");
    } finally {
      pendingReportsRef.current.delete(pendingKey);
    }
  }, [session, setError, setPosts]);

  return { reports, loadReports, moderateReport };
}
