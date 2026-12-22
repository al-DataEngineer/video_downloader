"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Film,
  Music,
  Sparkles,
} from "lucide-react";
import { formatFileSize, sanitizeFilename } from "@/lib/client/formatters";
import type { MediaFormat } from "@/types/media";

interface FormatTabsProps {
  title: string;
  formats: MediaFormat[];
  onDownloadStarted: (format: MediaFormat) => void;
  onNotify: (tone: "success" | "error" | "info", text: string) => void;
}

export function FormatTabs({
  title,
  formats,
  onDownloadStarted,
  onNotify,
}: FormatTabsProps) {
  const videos = formats.filter((f) => f.kind === "video");
  const audios = formats.filter((f) => f.kind === "audio");

  const [activeTab, setActiveTab] = useState<"video" | "audio">(
    videos.length > 0 ? "video" : "audio"
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [manualFallbackId, setManualFallbackId] = useState<string | null>(null);

  const visibleFormats = activeTab === "video" ? videos : audios;

  /**
   * Anti-403 direct browser download trigger:
   * Uses no-referrer anchor to avoid hotlink blocking from social CDNs,
   * and reveals a clean manual fallback link if browser blocks cross-origin download.
   */
  const handleDownload = (format: MediaFormat) => {
    const filename = sanitizeFilename(title, format.container);

    try {
      const anchor = document.createElement("a");
      anchor.href = format.url;
      anchor.download = filename;
      anchor.rel = "noopener noreferrer";
      anchor.referrerPolicy = "no-referrer";
      anchor.target = "_blank";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      setManualFallbackId(format.id);
      onDownloadStarted(format);
    } catch {
      setManualFallbackId(format.id);
      window.open(format.url, "_blank", "noopener,noreferrer");
      onNotify("info", "Unduhan dibuka di tab baru. Klik ikon simpan di pemutar video.");
    }
  };

  const handleCopyLink = async (format: MediaFormat) => {
    try {
      await navigator.clipboard.writeText(format.url);
      setCopiedId(format.id);
      onNotify("success", "Tautan unduhan berhasil disalin.");
      setTimeout(() => setCopiedId((prev) => (prev === format.id ? null : prev)), 2000);
    } catch {
      onNotify("error", "Gagal menyalin tautan ke clipboard.");
    }
  };

  return (
    <div className="space-y-4 border-t border-slate-100 pt-5 dark:border-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Pilihan format"
          className="inline-flex rounded-2xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "video"}
            disabled={videos.length === 0}
            onClick={() => setActiveTab("video")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition disabled:opacity-40 ${
              activeTab === "video"
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            <Film className="h-3.5 w-3.5" />
            Video ({videos.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "audio"}
            disabled={audios.length === 0}
            onClick={() => setActiveTab("audio")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition disabled:opacity-40 ${
              activeTab === "audio"
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            <Music className="h-3.5 w-3.5" />
            Audio ({audios.length})
          </button>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Unduhan langsung dari sumber ke perangkatmu
        </p>
      </div>

      <div className="space-y-2.5">
        {visibleFormats.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
            Tidak ada format {activeTab} yang tersedia untuk video ini.
          </div>
        ) : (
          visibleFormats.map((format) => {
            const sizeLabel = formatFileSize(format.fileSizeBytes);
            const showFallback = manualFallbackId === format.id;

            return (
              <div
                key={format.id}
                className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 transition hover:border-sky-300 hover:bg-white dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-sky-700/70 dark:hover:bg-slate-950 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      {format.label}
                    </span>
                    {format.isWatermarkFree && format.kind === "video" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-sky-700 dark:bg-sky-950 dark:text-sky-300">
                        <Sparkles className="h-2.5 w-2.5" />
                        No WM
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="rounded-md bg-slate-200/80 px-1.5 py-0.5 font-mono text-[11px] uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {format.container}
                    </span>
                    {sizeLabel && <span>{sizeLabel}</span>}
                    {showFallback && (
                      <span className="text-amber-600 dark:text-amber-400">
                        Tidak mulai otomatis? Klik &ldquo;Buka&rdquo;.
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyLink(format)}
                    title="Salin tautan langsung"
                    aria-label="Salin tautan langsung"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    {copiedId === format.id ? (
                      <Check className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </button>

                  <a
                    href={format.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    referrerPolicy="no-referrer"
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Buka
                  </a>

                  <button
                    type="button"
                    onClick={() => handleDownload(format)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-sky-600 px-4 text-xs font-semibold text-white shadow-sm shadow-sky-600/20 transition hover:bg-sky-500 active:scale-[0.98]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
