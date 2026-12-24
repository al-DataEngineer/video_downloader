"use client";

import { useEffect, useRef, useState } from "react";

const CROSSFADE_LEAD_SECONDS = 1.25;

/**
 * Dual-layer crossfading live wallpaper for BOTH desktop (>= 768px) and mobile (< 768px).
 * - Desktop: scenic samurai sunset (/desktop-bg.mp4, rotated landscape)
 * - Mobile: moonlit ocean night sky (/mobile-bg.mp4, native portrait 9:16)
 * Seamlessly blends the end of one loop into the start of the next with zero abrupt jump.
 */
export function DesktopLiveBackground() {
  const [mode, setMode] = useState<"none" | "desktop" | "mobile">("none");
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
      if (reducedMotionQuery.matches) {
        setMode("none");
      } else {
        setMode(desktopQuery.matches ? "desktop" : "mobile");
      }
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
    if (mode === "none") return;

    const videos = [videoARef.current, videoBRef.current];
    if (!videos[0] || !videos[1]) return;

    activeLayerRef.current = 0;
    isCrossfadingRef.current = false;
    setActiveLayer(0);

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
  }, [mode]);

  if (mode === "none") return null;

  const isDesktop = mode === "desktop";
  const src = isDesktop ? "/desktop-bg.mp4" : "/mobile-bg.mp4";
  const poster = isDesktop ? "/desktop-bg.jpg" : "/mobile-bg.jpg";
  const videoBaseClass = isDesktop
    ? "absolute left-1/2 top-1/2 h-[100vw] w-[100vh] max-w-none -translate-x-1/2 -translate-y-1/2 -rotate-90 object-cover transition-opacity duration-[1200ms] ease-in-out"
    : "absolute inset-0 h-full w-full object-cover transition-opacity duration-[1200ms] ease-in-out";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-slate-950"
    >
      <video
        key={`a-${mode}`}
        ref={videoARef}
        src={src}
        poster={poster}
        autoPlay
        muted
        playsInline
        preload="auto"
        className={`${videoBaseClass} ${activeLayer === 0 ? "opacity-100" : "opacity-0"}`}
      />
      <video
        key={`b-${mode}`}
        ref={videoBRef}
        src={src}
        muted
        playsInline
        preload="auto"
        className={`${videoBaseClass} ${activeLayer === 1 ? "opacity-100" : "opacity-0"}`}
      />
      <div
        className={
          isDesktop
            ? "absolute inset-0 bg-slate-950/38"
            : "absolute inset-0 bg-slate-950/35"
        }
      />
    </div>
  );
}
