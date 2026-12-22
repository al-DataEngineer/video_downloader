"use client";

import { useEffect, useRef, useState } from "react";

const CROSSFADE_LEAD_SECONDS = 1.25;

/**
 * Dual-layer crossfading live wallpaper rendered strictly on desktop (>= 768px).
 * Seamlessly blends the end of one loop into the start of the next so there is
 * no abrupt jump or stutter when the video restarts.
 */
export function DesktopLiveBackground() {
  const [shouldRenderVideo, setShouldRenderVideo] = useState(false);
  const [activeLayer, setActiveLayer] = useState<0 | 1>(0);

  const videoARef = useRef<HTMLVideoElement | null>(null);
  const videoBRef = useRef<HTMLVideoElement | null>(null);
  const isCrossfadingRef = useRef(false);
  const activeLayerRef = useRef<0 | 1>(0);

  useEffect(() => {
    const desktopQuery = window.matchMedia("(min-width: 768px)");
    const reducedMotionQuery = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    );

    const update = () => {
      setShouldRenderVideo(desktopQuery.matches && !reducedMotionQuery.matches);
    };

    update();
    desktopQuery.addEventListener("change", update);
    reducedMotionQuery.addEventListener("change", update);
    return () => {
      desktopQuery.removeEventListener("change", update);
      reducedMotionQuery.removeEventListener("change", update);
    };
  }, []);

  useEffect(() => {
    if (!shouldRenderVideo) return;

    const videos = [videoARef.current, videoBRef.current];
    if (!videos[0] || !videos[1]) return;

    activeLayerRef.current = 0;
    isCrossfadingRef.current = false;
    setActiveLayer(0);

    // Ensure the first layer starts smoothly
    videos[0].currentTime = 0;
    void videos[0].play().catch(() => {});

    let rafId = 0;
    let swapTimer: ReturnType<typeof setTimeout> | null = null;

    const tick = () => {
      const currentIdx = activeLayerRef.current;
      const nextIdx: 0 | 1 = currentIdx === 0 ? 1 : 0;
      const currentVideo = videos[currentIdx];
      const nextVideo = videos[nextIdx];

      if (
        currentVideo &&
        nextVideo &&
        !isCrossfadingRef.current &&
        Number.isFinite(currentVideo.duration) &&
        currentVideo.duration > CROSSFADE_LEAD_SECONDS * 2
      ) {
        const remaining = currentVideo.duration - currentVideo.currentTime;
        if (remaining <= CROSSFADE_LEAD_SECONDS) {
          isCrossfadingRef.current = true;
          nextVideo.currentTime = 0;
          void nextVideo.play().catch(() => {});
          activeLayerRef.current = nextIdx;
          setActiveLayer(nextIdx);

          // Pause previous layer slightly after the fade finishes
          if (swapTimer) clearTimeout(swapTimer);
          swapTimer = setTimeout(() => {
            currentVideo.pause();
            currentVideo.currentTime = 0;
            isCrossfadingRef.current = false;
          }, Math.round(CROSSFADE_LEAD_SECONDS * 1000) + 150);
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (swapTimer) clearTimeout(swapTimer);
    };
  }, [shouldRenderVideo]);

  if (!shouldRenderVideo) return null;

  const videoBaseClass =
    "absolute left-1/2 top-1/2 h-[100vw] w-[100vh] max-w-none -translate-x-1/2 -translate-y-1/2 -rotate-90 object-cover transition-opacity duration-[1200ms] ease-in-out";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 hidden overflow-hidden bg-slate-950 md:block"
    >
      {/* Layer A */}
      <video
        ref={videoARef}
        src="/desktop-bg.mp4"
        poster="/desktop-bg.jpg"
        autoPlay
        muted
        playsInline
        preload="auto"
        className={`${videoBaseClass} ${activeLayer === 0 ? "opacity-100" : "opacity-0"}`}
      />
      {/* Layer B (preloaded standby for seamless crossfade loop) */}
      <video
        ref={videoBRef}
        src="/desktop-bg.mp4"
        muted
        playsInline
        preload="auto"
        className={`${videoBaseClass} ${activeLayer === 1 ? "opacity-100" : "opacity-0"}`}
      />
      <div className="absolute inset-0 bg-slate-950/38" />
    </div>
  );
}
