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
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestVersionRef.current += 1;
    };
  }, []);

  const loadReports = useCallback(async () => {
    if (!mountedRef.current || !session) return;
    const requestVersion = ++requestVersionRef.current;
    try {
      const result = await request<{ items: Report[] }>(
        "/api/v1/community/admin/reports",
        session.accessToken,
      );
      if (mountedRef.current && requestVersion === requestVersionRef.current) setReports(result.items);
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
    try {
      if (postId && status === "resolved") {
        await request(
          `/api/v1/community/admin/posts/${postId}`,
          session.accessToken,
          { method: "PATCH", body: JSON.stringify({ status: "hidden" }) },
        );
        if (!mountedRef.current) return;
      }
      await request(
        `/api/v1/community/admin/reports/${id}`,
        session.accessToken,
        { method: "PATCH", body: JSON.stringify({ status }) },
      );
      if (!mountedRef.current) return;
      setReports(items => items.filter(item => item.id !== id));
      if (postId && status === "resolved") {
        setPosts(items => items.filter(item => item.id !== postId));
      }
    } catch (cause) {
      if (!mountedRef.current || isStaleSessionRequest(cause)) return;
      setError(cause instanceof Error ? cause.message : "تعذر تنفيذ إجراء الإشراف");
    }
  }, [session, setError, setPosts]);

  return { reports, loadReports, moderateReport };
}
