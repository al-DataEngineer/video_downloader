"use client";

import { useEffect, useState } from "react";

/**
 * Renders the animated live wallpaper strictly on desktop viewports (>= 768px).
 * Mobile browsers never mount the <video> element and download 0 bytes.
 */
export function DesktopLiveBackground() {
  const [shouldRenderVideo, setShouldRenderVideo] = useState(false);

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

  if (!shouldRenderVideo) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 hidden overflow-hidden bg-slate-950 md:block"
    >
      {/* Source pin video is rotated 90° clockwise; rotate -90° so landscape fills viewport */}
      <video
        src="/desktop-bg.mp4"
        poster="/desktop-bg.jpg"
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
        className="absolute left-1/2 top-1/2 h-[100vw] w-[100vh] max-w-none -translate-x-1/2 -translate-y-1/2 -rotate-90 object-cover"
      />
      <div className="absolute inset-0 bg-slate-950/38" />
    </div>
  );
}
