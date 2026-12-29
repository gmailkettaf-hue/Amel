import { useRef, useState, type FormEvent } from "react";
import { api, isStaleSessionRequest, type AmalSession } from "@amal/ui";
import type { LibraryReel } from "./types";

export function useReelsLibrary(
  session: AmalSession | null,
  sessionActionRef: { current: number },
  setShowLogin: (show: boolean) => void,
  setError: (message: string) => void,
) {
  const libraryRequestRef = useRef(0);
  const [library, setLibrary] = useState<LibraryReel[]>([]);
  const [selectedVideo, setSelectedVideo] = useState<File | null>(null);
  const [uploadCaption, setUploadCaption] = useState("");
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadStatus, setUploadStatus] = useState("");

  async function loadLibrary(currentSession: AmalSession | null = session) {
    const requestId = ++libraryRequestRef.current;
    if (!currentSession) { setShowLogin(true); return; }
    if (!currentSession.user.roles.some(role => ["artisan", "admin", "super_admin"].includes(role))) {
      setLibrary([]);
      setError("مكتبة Reels متاحة للحرفي والمالك والإدارة.");
      return;
    }
    try {
      const result = await api<{ items: LibraryReel[] }>("/api/v1/reels/me/library");
      if (requestId === libraryRequestRef.current) setLibrary(result.items);
    } catch (cause) {
      if (!isStaleSessionRequest(cause) && requestId === libraryRequestRef.current) {
        setError(cause instanceof Error ? cause.message : "تعذر تحميل المكتبة");
      }
    }
  }

  async function submitReel(id: string) {
    const actionVersion = sessionActionRef.current;
    setUploadBusy(true);
    setError("");
    setUploadStatus("جارٍ إرسال المقطع إلى المراجعة…");
    try {
      await api(`/api/v1/reels/${id}/submit`, { method: "POST" });
      if (actionVersion !== sessionActionRef.current) return;
      setUploadStatus("تم إرسال المقطع للمراجعة الإدارية.");
      await loadLibrary();
    } catch (cause) {
      if (!isStaleSessionRequest(cause) && actionVersion === sessionActionRef.current) {
        setError(cause instanceof Error ? cause.message : "تعذر إرسال المقطع للمراجعة");
        setUploadStatus("");
      }
    } finally {
      if (actionVersion === sessionActionRef.current) setUploadBusy(false);
    }
  }

  async function uploadVideo(event: FormEvent) {
    event.preventDefault();
    if (!session) { setShowLogin(true); return; }
    if (!selectedVideo) return;
    const actionVersion = sessionActionRef.current;
    setUploadBusy(true);
    setUploadStatus("جارٍ تجهيز مساحة الرفع…");
    setError("");
    try {
      const created = await api<{ mediaAssetId: string; uploadUrl: string }>("/api/v1/reels/uploads", { method: "POST" });
      if (actionVersion !== sessionActionRef.current) return;
      setUploadStatus("جارٍ رفع الفيديو إلى Mux…");
      const sent = await fetch(created.uploadUrl, {
        method: "PUT",
        body: selectedVideo,
        headers: { "content-type": selectedVideo.type || "video/mp4" },
      });
      if (actionVersion !== sessionActionRef.current) return;
      if (!sent.ok) throw new Error("فشل رفع الفيديو إلى خدمة Mux");
      let ready = false;
      for (let attempt = 0; attempt < 90; attempt += 1) {
        setUploadStatus("تم الرفع؛ يجري تجهيز الفيديو للعرض…");
        await new Promise(resolve => window.setTimeout(resolve, 3000));
        if (actionVersion !== sessionActionRef.current) return;
        const status = await api<{ status: string; error?: string | null }>(`/api/v1/reels/uploads/${created.mediaAssetId}/status`);
        if (actionVersion !== sessionActionRef.current) return;
        if (status.status === "ready") { ready = true; break; }
        if (status.status === "errored" || status.status === "cancelled" || status.status === "timed_out") {
          throw new Error(status.error || "تعذرت معالجة الفيديو");
        }
      }
      if (!ready) throw new Error("استغرق تجهيز الفيديو وقتاً أطول من المتوقع. أعد فتح المكتبة للتحقق من حالته.");
      await api("/api/v1/reels/drafts", {
        method: "POST",
        body: JSON.stringify({ mediaAssetId: created.mediaAssetId, caption: uploadCaption.trim() || null }),
      });
      if (actionVersion !== sessionActionRef.current) return;
      setSelectedVideo(null);
      setUploadCaption("");
      setUploadStatus("اكتمل رفع الفيديو وحُفظ كمسودة للمراجعة.");
      await loadLibrary();
    } catch (cause) {
      if (!isStaleSessionRequest(cause) && actionVersion === sessionActionRef.current) {
        setError(cause instanceof Error ? cause.message : "تعذر رفع الفيديو");
        setUploadStatus("");
      }
    } finally {
      if (actionVersion === sessionActionRef.current) setUploadBusy(false);
    }
  }

  return {
    libraryRequestRef, library, setLibrary, selectedVideo, setSelectedVideo,
    uploadCaption, setUploadCaption, uploadBusy, setUploadBusy, uploadStatus,
    setUploadStatus, loadLibrary, submitReel, uploadVideo,
  };
}
