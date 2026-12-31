import { useEffect, useRef, type MutableRefObject } from "react";

type Props = {
  src: string;
  poster?: string | null;
  title: string;
  activeVideoRef: MutableRefObject<HTMLVideoElement | null>;
  onPlay: () => void;
};

export default function ReelVideo({ src, poster, title, activeVideoRef, onPlay }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);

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
      loop
      width={720}
      height={1280}
      loading="lazy"
      preload="metadata"
      onPlay={handlePlay}
      onPause={handlePause}
    />
  );
}
