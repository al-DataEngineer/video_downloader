"use client";

import { useState } from "react";
import {
  Clock,
  Image as ImageIcon,
  RotateCcw,
  User,
  Zap,
} from "lucide-react";
import { formatDuration, sanitizeFilename } from "@/lib/client/formatters";
import { PLATFORM_META } from "@/lib/client/platform";
import type { NormalizedMediaResult } from "@/types/media";

interface VideoCardProps {
  media: NormalizedMediaResult;
  cacheStatus: "hit" | "coalesced" | "miss";
  onReset: () => void;
  onNotify: (tone: "success" | "error" | "info", text: string) => void;
}

export function VideoCard({
  media,
  cacheStatus,
  onReset,
  onNotify,
}: VideoCardProps) {
  const [imgError, setImgError] = useState(false);
  const platform = PLATFORM_META[media.platform];
  const durationLabel = formatDuration(media.durationSeconds);

  const handleSaveThumbnail = async () => {
    if (!media.thumbnailUrl) return;
    const filename = sanitizeFilename(`${media.title}-thumbnail`, "jpg");
    try {
      const response = await fetch(media.thumbnailUrl, { mode: "cors" });
      if (!response.ok) throw new Error("fetch failed");
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 2_000);
      onNotify("success", "Thumbnail berhasil disimpan.");
    } catch {
      window.open(media.thumbnailUrl, "_blank", "noopener,noreferrer");
      onNotify("info", "Thumbnail dibuka di tab baru untuk disimpan manual.");
    }
  };

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:gap-5">
      <div className="flex items-start gap-3 sm:contents">
        <div className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-xl border border-green-400/60 bg-slate-950 sm:w-60 sm:rounded-2xl">
          {media.thumbnailUrl && !imgError ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={media.thumbnailUrl}
              alt={media.title}
              onError={() => setImgError(true)}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-slate-400">
              <ImageIcon className="h-5 w-5 sm:h-7 sm:w-7" />
              <span className="hidden text-xs font-medium sm:inline">Tanpa Pratinjau</span>
            </div>
          )}

          {durationLabel && (
            <span className="absolute bottom-1 right-1 inline-flex items-center gap-0.5 rounded-md bg-slate-950/85 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm sm:bottom-2 sm:right-2 sm:gap-1 sm:rounded-lg sm:px-2 sm:text-[11px]">
              <Clock className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
              {durationLabel}
            </span>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col justify-between gap-2 sm:gap-3">
          <div className="space-y-1 sm:space-y-2">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span
                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold sm:px-2.5 sm:text-xs ${platform.badgeClass}`}
              >
                {platform.label}
              </span>
              {cacheStatus !== "miss" && (
                <span className="inline-flex items-center gap-0.5 rounded-full border border-emerald-500/40 bg-emerald-950/60 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300 sm:gap-1 sm:px-2 sm:text-[11px]">
                  <Zap className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                  Cache
                </span>
              )}
            </div>

            <h2 className="line-clamp-2 text-[13px] font-bold leading-snug text-white sm:text-lg">
              {media.title}
            </h2>

            {media.author && (
              <p className="flex items-center gap-1 text-[11px] text-slate-300 sm:gap-1.5 sm:text-sm">
                <User className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" />
                <span className="truncate">{media.author}</span>
              </p>
            )}
          </div>

          <div className="hidden flex-wrap items-center gap-2 pt-1 sm:flex">
            {media.thumbnailUrl && !imgError && (
              <button
                type="button"
                onClick={handleSaveThumbnail}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-green-400/55 bg-slate-900/75 px-3 text-xs font-semibold text-slate-100 transition hover:bg-slate-800/90"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                Simpan Thumbnail
              </button>
            )}

            <button
              type="button"
              onClick={onReset}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-green-400/55 bg-slate-900/75 px-3 text-xs font-semibold text-slate-100 transition hover:bg-slate-800/90 hover:text-green-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Unduh Lainnya
            </button>
          </div>
        </div>
      </div>

      {/* Compact side-by-side actions on mobile */}
      <div className="flex items-center gap-2 sm:hidden">
        {media.thumbnailUrl && !imgError && (
          <button
            type="button"
            onClick={handleSaveThumbnail}
            className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-xl border border-green-400/45 bg-slate-900/70 px-2.5 text-[11px] font-semibold text-slate-100 transition active:scale-[0.98]"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            Thumbnail
          </button>
        )}
        <button
          type="button"
          onClick={onReset}
          className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-xl border border-green-400/45 bg-slate-900/70 px-2.5 text-[11px] font-semibold text-slate-100 transition active:scale-[0.98]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Unduh Lagi
        </button>
      </div>
    </div>
  );
}
