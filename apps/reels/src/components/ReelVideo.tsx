import { useEffect, useRef, type MutableRefObject } from "react";
import { api } from "@amal/ui";

type Props = {
  src: string;
  reelId: string;
  poster?: string | null;
  title: string;
  activeVideoRef: MutableRefObject<HTMLVideoElement | null>;
  preloadHint?: "none" | "metadata" | "auto";
  onPlay: () => void;
  loop?: boolean;
  onEnded?: () => void;
};

export default function ReelVideo({ src, reelId, poster, title, activeVideoRef, preloadHint = "none", onPlay, loop = true, onEnded }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const preloadHintRef = useRef(preloadHint);
  preloadHintRef.current = preloadHint;
  const watchSessionRef = useRef<string | null>(null);
  const watchSessionPromiseRef = useRef<Promise<string | null> | null>(null);
  const lastWatchSentAtRef = useRef(0);
  const lastWatchTimeRef = useRef(0);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const releasePlayback = () => {
      video.pause();
      if (activeVideoRef.current === video) activeVideoRef.current = null;
    };

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion || typeof IntersectionObserver === "undefined") {
      return releasePlayback;
    }

    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.target !== video) continue;
        const desiredPreload = entry.isIntersecting && entry.intersectionRatio >= 0.65 ? "auto" : preloadHintRef.current;
        if (video.preload !== desiredPreload) {
          video.preload = desiredPreload;
          if (desiredPreload !== "none" && video.readyState === 0) video.load();
        }
        if (entry.isIntersecting && entry.intersectionRatio >= 0.65 && document.visibilityState === "visible") {
          const previousVideo = activeVideoRef.current;
          activeVideoRef.current = video;
          if (previousVideo && previousVideo !== video) previousVideo.pause();
          video.muted = true;
          void video.play().catch(() => {
            if (activeVideoRef.current === video) activeVideoRef.current = null;
          });
        } else {
          releasePlayback();
        }
      }
    }, { threshold: [0, 0.65] });

    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible") releasePlayback();
      else {
        observer.unobserve(video);
        observer.observe(video);
      }
    };

    observer.observe(video);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      releasePlayback();
    };
  }, [activeVideoRef]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || video.preload === preloadHint) return;
    video.preload = preloadHint;
    if (preloadHint !== "none" && video.readyState === 0) video.load();
  }, [preloadHint]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let disposed = false;
    const ensureSession = async (): Promise<string | null> => {
      if (watchSessionRef.current) return watchSessionRef.current;
      if (watchSessionPromiseRef.current) return watchSessionPromiseRef.current;
      watchSessionPromiseRef.current = api<{sessionId:string}>("/api/v1/reels/" + reelId + "/watch-session", { method: "POST" })
        .then(result => { if (!disposed) watchSessionRef.current = result.sessionId; return disposed ? null : result.sessionId; })
        .catch(() => null).finally(() => { watchSessionPromiseRef.current = null; });
      return watchSessionPromiseRef.current;
    };
    const reportProgress = async (force = false) => {
      if (!Number.isFinite(video.duration) || video.duration <= 0 || video.currentTime <= 0) return;
      const now = Date.now();
      if (!force && (now - lastWatchSentAtRef.current < 8000 || video.currentTime - lastWatchTimeRef.current < 6)) return;
      const sessionId = await ensureSession();
      if (!sessionId || disposed) return;
      const currentTime = video.currentTime;
      try {
        const result = await api<{accepted:boolean}>("/api/v1/reels/" + reelId + "/watch-session/" + sessionId, { method: "POST", body: JSON.stringify({ currentTime, duration: video.duration }) });
        if (result.accepted) { lastWatchSentAtRef.current = now; lastWatchTimeRef.current = currentTime; }
      } catch { /* Analytics must never interrupt playback. */ }
    };
    const start = () => { void ensureSession(); };
    const progress = () => { void reportProgress(); };
    const finish = () => { void reportProgress(true); };
    const seeking = () => { void reportProgress(true); };
    video.addEventListener("play", start);
    video.addEventListener("timeupdate", progress);
    video.addEventListener("pause", finish);
    video.addEventListener("ended", finish);
    video.addEventListener("seeking", seeking);
    return () => {
      disposed = true;
      video.removeEventListener("play", start);
      video.removeEventListener("timeupdate", progress);
      video.removeEventListener("pause", finish);
      video.removeEventListener("ended", finish);
      video.removeEventListener("seeking", seeking);
    };
  }, [reelId]);

  function handlePlay() {
    const video = videoRef.current;
    if (video) {
      const previousVideo = activeVideoRef.current;
      activeVideoRef.current = video;
      if (previousVideo && previousVideo !== video) previousVideo.pause();
    }
    onPlay();
  }

  function handlePause() {
    if (activeVideoRef.current === videoRef.current) activeVideoRef.current = null;
  }

  return (
    <video
      ref={videoRef}
      className="reel-video"
      src={src}
      poster={poster || undefined}
      title={title}
      aria-label={title}
      controls
      playsInline
      muted
      loop={loop}
      onEnded={onEnded}
      width={720}
      height={1280}
      preload={preloadHint}
      onPlay={handlePlay}
      onPause={handlePause}
    />
  );
}
