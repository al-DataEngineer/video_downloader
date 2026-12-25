"use client";

import { ExternalLink } from "lucide-react";
import {
  resolveAdSlot,
  type AdPlacement,
  type ResolveAdOptions,
} from "@/config/monetization";

interface AdSlotProps extends ResolveAdOptions {
  placement: AdPlacement;
  className?: string;
}

export function AdSlot({
  placement,
  enabled,
  mode,
  affiliate,
  network,
  className = "",
}: AdSlotProps) {
  const resolved = resolveAdSlot(placement, {
    enabled,
    mode,
    affiliate,
    network,
  });

  // Jangan render kotak kosong atau placeholder saat iklan belum diaktifkan / URL tidak valid.
  if (!resolved) return null;

  if (resolved.mode === "network") {
    const { iframeSrc, title, minHeightPx = 90 } = resolved.slot;
    return (
      <aside
        aria-label={title}
        className={`w-full overflow-hidden rounded-2xl border border-green-400/30 bg-slate-950/55 p-2 backdrop-blur-md ${className}`}
      >
        <div className="mb-1 flex items-center justify-end px-1">
          <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
            Iklan
          </span>
        </div>
        <div
          className="flex w-full items-center justify-center overflow-hidden rounded-xl bg-slate-900/40"
          style={{ minHeight: `${minHeightPx}px` }}
        >
          <iframe
            src={iframeSrc}
            title={title}
            loading="lazy"
            referrerPolicy="no-referrer"
            sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
            className="h-full w-full border-0"
            style={{ minHeight: `${minHeightPx}px` }}
          />
        </div>
      </aside>
    );
  }

  const { title, description, ctaLabel, href, badgeText = "Sponsor" } =
    resolved.banner;

  return (
    <aside
      aria-label={`Konten ${badgeText}: ${title}`}
      className={`w-full rounded-2xl border border-green-400/40 bg-slate-950/60 p-4 shadow-lg shadow-black/25 backdrop-blur-md transition hover:border-green-300/70 ${className}`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex shrink-0 items-center rounded-full border border-amber-400/45 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300">
              {badgeText}
            </span>
            <p className="truncate text-sm font-semibold text-white">{title}</p>
          </div>
          {description && (
            <p className="line-clamp-1 text-xs text-slate-300">{description}</p>
          )}
        </div>

        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer sponsored"
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-green-400/70 bg-green-500/90 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-green-500/20 transition hover:bg-green-500 active:scale-[0.98]"
        >
          <span>{ctaLabel}</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>
    </aside>
  );
}

