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
    <div className="flex flex-col gap-5 sm:flex-row">
      <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-green-400 bg-white dark:border-green-500/70 dark:bg-slate-950 sm:w-60 sm:shrink-0">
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
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-slate-400 dark:text-slate-600">
            <ImageIcon className="h-7 w-7" />
            <span className="text-xs font-medium">Tanpa Pratinjau</span>
          </div>
        )}

        {durationLabel && (
          <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg bg-slate-950/80 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
            <Clock className="h-3 w-3" />
            {durationLabel}
          </span>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${platform.badgeClass}`}
            >
              {platform.label}
            </span>
            {cacheStatus !== "miss" && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                <Zap className="h-3 w-3" />
                Instan (Cache)
              </span>
            )}
          </div>

          <h2 className="line-clamp-2 text-base font-bold leading-snug text-slate-900 dark:text-white md:text-white sm:text-lg">
            {media.title}
          </h2>

          {media.author && (
            <p className="flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400 md:text-slate-300">
              <User className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{media.author}</span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {media.thumbnailUrl && !imgError && (
            <button
              type="button"
              onClick={handleSaveThumbnail}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-green-400 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-green-50 dark:border-green-500/70 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 md:border-green-400/55 md:bg-slate-900/75 md:text-slate-100 md:hover:bg-slate-800/90"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              Simpan Thumbnail
            </button>
          )}

          <button
            type="button"
            onClick={onReset}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-green-400 bg-white px-3 text-xs font-semibold text-slate-600 transition hover:bg-green-50 hover:text-green-700 dark:border-green-500/70 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white md:border-green-400/55 md:bg-slate-900/75 md:text-slate-100 md:hover:bg-slate-800/90 md:hover:text-green-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Unduh Lainnya
          </button>
        </div>
      </div>
    </div>
  );
}
