import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, isStaleSessionRequest, type AmalSession } from "@amal/ui";
import type { LibraryReel } from "./types";

export function useReelsLibrary(
  session: AmalSession | null,
  sessionActionRef: { current: number },
  setShowLogin: (show: boolean) => void,
  setError: (message: string) => void,
) {
  const libraryRequestRef = useRef(0);
  const mountedRef = useRef(false);
  const pendingUploadActionsRef = useRef(new Set<number>());
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      libraryRequestRef.current += 1;
      pendingUploadActionsRef.current.clear();
    };
  }, []);
  const [library, setLibrary] = useState<LibraryReel[]>([]);
  const [selectedVideo, setSelectedVideo] = useState<File | null>(null);
  const [uploadCaption, setUploadCaption] = useState("");
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadStatus, setUploadStatus] = useState("");

  async function loadLibrary(currentSession: AmalSession | null = session) {
    if (!mountedRef.current) return;
    const requestId = ++libraryRequestRef.current;
    if (!currentSession) { setShowLogin(true); return; }
    if (!currentSession.user.roles.some(role => ["artisan", "admin", "super_admin"].includes(role))) {
      setLibrary([]);
      setError("مكتبة Reels متاحة للحرفي والمالك والإدارة.");
      return;
    }
    try {
      const result = await api<{ items: LibraryReel[] }>("/api/v1/reels/me/library");
      if (mountedRef.current && requestId === libraryRequestRef.current) setLibrary(result.items);
    } catch (cause) {
      if (mountedRef.current && !isStaleSessionRequest(cause) && requestId === libraryRequestRef.current) {
        setError(cause instanceof Error ? cause.message : "تعذر تحميل المكتبة");
      }
    }
  }

  async function submitReel(id: string) {
    if (!mountedRef.current) return;
    const actionVersion = sessionActionRef.current;
    if (pendingUploadActionsRef.current.has(actionVersion)) return;
    pendingUploadActionsRef.current.add(actionVersion);
    setUploadBusy(true);
    setError("");
    setUploadStatus("جارٍ إرسال المقطع إلى المراجعة…");
    try {
      await api(`/api/v1/reels/${id}/submit`, { method: "POST" });
      if (!mountedRef.current || actionVersion !== sessionActionRef.current) return;
      setUploadStatus("تم إرسال المقطع للمراجعة الإدارية.");
      await loadLibrary();
    } catch (cause) {
      if (mountedRef.current && !isStaleSessionRequest(cause) && actionVersion === sessionActionRef.current) {
        setError(cause instanceof Error ? cause.message : "تعذر إرسال المقطع للمراجعة");
        setUploadStatus("");
      }
    } finally {
      pendingUploadActionsRef.current.delete(actionVersion);
      if (mountedRef.current && actionVersion === sessionActionRef.current) setUploadBusy(false);
    }
  }

  async function uploadVideo(event: FormEvent) {
    event.preventDefault();
    if (!mountedRef.current) return;
    if (!session) { setShowLogin(true); return; }
    if (!selectedVideo) return;
    if (selectedVideo.size > 50 * 1024 * 1024) { setError("حجم الفيديو يجب ألا يتجاوز 50 ميغابايت."); return; }
    const actionVersion = sessionActionRef.current;
    if (pendingUploadActionsRef.current.has(actionVersion)) return;
    pendingUploadActionsRef.current.add(actionVersion);
    setUploadBusy(true);
    setUploadStatus("جارٍ تجهيز مساحة الرفع…");
    setError("");
    let uploadedAssetId: string | null = null;
    try {
      const created = await api<{ mediaAssetId: string; status: string }>("/api/v1/reels/uploads", {
        method: "POST",
        body: selectedVideo,
        headers: { "Content-Type": selectedVideo.type || "video/mp4" },
      });
      uploadedAssetId = created.mediaAssetId;
      if (!mountedRef.current || actionVersion !== sessionActionRef.current) {
        await api(`/api/v1/reels/uploads/${uploadedAssetId}`, { method: "DELETE" }).catch(cleanupError => {
          console.error("AMAL failed to clean up an incomplete Reel upload:", cleanupError instanceof Error ? cleanupError.name : "UnknownError");
        });
        uploadedAssetId = null;
        return;
      }
      if (created.status !== "ready") throw new Error("لم يكتمل حفظ الفيديو في R2");
      setUploadStatus("تم حفظ الفيديو في التخزين الآمن…");
      await api("/api/v1/reels/drafts", {
        method: "POST",
        body: JSON.stringify({ mediaAssetId: created.mediaAssetId, caption: uploadCaption.trim() || null }),
      });
      uploadedAssetId = null;
      if (!mountedRef.current || actionVersion !== sessionActionRef.current) return;
      setSelectedVideo(null);
      setUploadCaption("");
      setUploadStatus("اكتمل رفع الفيديو وحُفظ كمسودة للمراجعة.");
      await loadLibrary();
    } catch (cause) {
      if (uploadedAssetId) {
        await api(`/api/v1/reels/uploads/${uploadedAssetId}`, { method: "DELETE" }).catch(cleanupError => {
          console.error("AMAL failed to clean up an incomplete Reel upload:", cleanupError instanceof Error ? cleanupError.name : "UnknownError");
        });
      }
      if (mountedRef.current && !isStaleSessionRequest(cause) && actionVersion === sessionActionRef.current) {
        setError(cause instanceof Error ? cause.message : "تعذر رفع الفيديو");
        setUploadStatus("");
      }
    } finally {
      pendingUploadActionsRef.current.delete(actionVersion);
      if (mountedRef.current && actionVersion === sessionActionRef.current) setUploadBusy(false);
    }
  }

  return {
    libraryRequestRef, library, setLibrary, selectedVideo, setSelectedVideo,
    uploadCaption, setUploadCaption, uploadBusy, setUploadBusy, uploadStatus,
    setUploadStatus, loadLibrary, submitReel, uploadVideo,
  };
}
