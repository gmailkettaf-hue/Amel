import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, uploadApiWithProgress, isStaleSessionRequest, type AmalSession } from "@amal/ui";
import type { LibraryReel } from "./types";

export function useReelsLibrary(
  session: AmalSession | null,
  sessionLoading: boolean,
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
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStatus, setUploadStatus] = useState("");

  async function loadLibrary(currentSession: AmalSession | null = session) {
    if (!mountedRef.current) return;
    const requestId = ++libraryRequestRef.current;
    if (!currentSession) { if (!sessionLoading) setShowLogin(true); return; }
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

  async function deleteReel(id: string) {
    if (!mountedRef.current) return;
    if (!session) {
      if (!sessionLoading) setShowLogin(true);
      return;
    }
    if (!session.user.roles.some(role => ["artisan", "admin", "super_admin"].includes(role))) {
      setError("حذف المقاطع متاح لصاحب المقطع فقط.");
      return;
    }
    const actionVersion = sessionActionRef.current;
    if (pendingUploadActionsRef.current.has(actionVersion)) return;
    pendingUploadActionsRef.current.add(actionVersion);
    libraryRequestRef.current += 1;
    setUploadBusy(true);
    setError("");
    setUploadStatus("جارٍ حذف المقطع…");
    try {
      await api(`/api/v1/reels/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!mountedRef.current || actionVersion !== sessionActionRef.current) return;
      setLibrary(current => current.filter(item => item.id !== id));
      setUploadStatus("تم حذف المقطع من مكتبتك.");
    } catch (cause) {
      if (mountedRef.current && !isStaleSessionRequest(cause) && actionVersion === sessionActionRef.current) {
        setError(cause instanceof Error ? cause.message : "تعذر حذف المقطع.");
        setUploadStatus("");
      }
    } finally {
      pendingUploadActionsRef.current.delete(actionVersion);
      if (mountedRef.current && actionVersion === sessionActionRef.current) setUploadBusy(false);
    }
  }

  async function createPoster(file: File): Promise<Blob | null> {
    if (typeof URL.createObjectURL !== "function") return null;
    let source: string;
    try { source = URL.createObjectURL(file); } catch { return null; }
    const video = document.createElement("video");
    video.muted = true; video.preload = "metadata"; video.src = source;
    try {
      if (!video.canPlayType(file.type || "video/mp4")) return null;
      await new Promise<void>((resolve, reject) => { video.onloadedmetadata = () => resolve(); video.onerror = () => reject(new Error("Video metadata unavailable")); });
      const targetTime = Number.isFinite(video.duration) && video.duration > 0 ? Math.min(1, video.duration / 2) : 0;
      if (targetTime > 0) await new Promise<void>((resolve, reject) => { video.onseeked = () => resolve(); video.onerror = () => reject(new Error("Video frame unavailable")); video.currentTime = targetTime; });
      const width = video.videoWidth, height = video.videoHeight;
      if (!width || !height) return null;
      const scale = Math.min(1, 720 / width, 1280 / height), canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(width * scale)); canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext("2d"); if (!context) return null;
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      return await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.72));
    } catch { return null; }
    finally { video.removeAttribute("src"); video.load(); URL.revokeObjectURL(source); }
  }

  async function uploadVideo(event: FormEvent) {
    event.preventDefault();
    if (!mountedRef.current) return;
    if (!session) { if (!sessionLoading) setShowLogin(true); return; }
    if (!selectedVideo) return;
    if (selectedVideo.size > 50 * 1024 * 1024) { setError("حجم الفيديو يجب ألا يتجاوز 50 ميغابايت."); return; }
    const actionVersion = sessionActionRef.current;
    if (pendingUploadActionsRef.current.has(actionVersion)) return;
    pendingUploadActionsRef.current.add(actionVersion);
    setUploadBusy(true);
    setUploadProgress(0);
    setUploadStatus("جارٍ التحقق من حصة النشر ومساحة التخزين…");
    setError("");
    let uploadedAssetId: string | null = null;
    try {
      const quota = await api<{ allowed: boolean; reason: "environment_storage" | "daily_publication_limit" | "pending_upload_limit" | null }>(
        `/api/v1/reels/uploads/quota?sizeBytes=${selectedVideo.size}`,
      );
      if (!quota.allowed) {
        throw new Error(quota.reason === "daily_publication_limit"
          ? "نشرت مقطعاً اليوم. يمكنك نشر مقطع جديد ابتداءً من الغد."
          : quota.reason === "pending_upload_limit"
            ? "لديك مقطع قيد الإعداد أو المراجعة. أكمله أو احذفه قبل رفع مقطع آخر."
            : "مساحة تخزين البيئة غير كافية لهذا الفيديو. لم يبدأ الرفع.");
      }
      if (!mountedRef.current || actionVersion !== sessionActionRef.current) return;
      setUploadStatus("جارٍ رفع الفيديو: 0٪");
      const created = await uploadApiWithProgress<{ mediaAssetId: string; status: string }>(
        "/api/v1/reels/uploads",
        selectedVideo,
        percent => {
          if (mountedRef.current && actionVersion === sessionActionRef.current) {
            setUploadProgress(percent);
            setUploadStatus(percent < 100 ? `جارٍ رفع الفيديو: ${percent}٪` : "اكتمل نقل الفيديو، جارٍ التحقق والحفظ…");
          }
        },
      );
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
      const poster = await createPoster(selectedVideo);
      if (poster && poster.size <= 300 * 1024) {
        try { await api("/api/v1/reels/uploads/" + created.mediaAssetId + "/poster", { method: "PUT", body: poster, headers: { "Content-Type": "image/jpeg" } }); }
        catch (posterError) { console.warn("AMAL Reel poster upload skipped:", posterError instanceof Error ? posterError.name : "UnknownError"); }
      }
      const publication = await api<{ id: string; state: "draft" | "published" }>("/api/v1/reels/drafts", {
        method: "POST",
        body: JSON.stringify({ mediaAssetId: created.mediaAssetId, caption: uploadCaption.trim() || null }),
      });
      uploadedAssetId = null;
      if (!mountedRef.current || actionVersion !== sessionActionRef.current) return;
      setSelectedVideo(null);
      setUploadCaption("");
      setUploadStatus(publication.state === "published" ? "تم نشر الفيديو مباشرة بنجاح." : "اكتمل الرفع وحُفظ الفيديو كمسودة. أرسله للمراجعة قبل ظهوره للعامة.");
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
    uploadCaption, setUploadCaption, uploadBusy, setUploadBusy, uploadProgress, uploadStatus,
    setUploadStatus, loadLibrary, submitReel, deleteReel, uploadVideo,
  };
}
