"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Film,
  Loader2,
  Music,
  Sparkles,
  Volume2,
  Wand2,
} from "lucide-react";
import {
  extractAndDownloadAudio,
  type AudioExtractionProgress,
} from "@/lib/client/audio-extractor";
import { formatFileSize, sanitizeFilename } from "@/lib/client/formatters";
import type { MediaFormat, PlatformId } from "@/types/media";

interface FormatTabsProps {
  title: string;
  platform: PlatformId;
  formats: MediaFormat[];
  isFetchingYoutubeMp3: boolean;
  onFetchYoutubeMp3: () => Promise<void>;
  onDownloadStarted: (format: MediaFormat) => void;
  onAudioExtracted: (result: { filename: string; format: "mp3" | "wav" }) => void;
  onNotify: (tone: "success" | "error" | "info", text: string) => void;
}

export function FormatTabs({
  title,
  platform,
  formats,
  isFetchingYoutubeMp3,
  onFetchYoutubeMp3,
  onDownloadStarted,
  onAudioExtracted,
  onNotify,
}: FormatTabsProps) {
  const videos = formats.filter((f) => f.kind === "video");
  const audios = formats.filter((f) => f.kind === "audio");

  const [activeTab, setActiveTab] = useState<"video" | "audio">(
    videos.length > 0 ? "video" : "audio"
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [manualFallbackId, setManualFallbackId] = useState<string | null>(null);
  const [isExtractingAudio, setIsExtractingAudio] = useState(false);
  const [extractProgress, setExtractProgress] =
    useState<AudioExtractionProgress | null>(null);

  const extractableVideo = videos.find(
    (v) => v.hasAudio !== false && Boolean(v.audioProxyToken)
  );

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
      onNotify(
        "info",
        "Unduhan dibuka di tab baru. Klik ikon simpan di pemutar video."
      );
    }
  };

  const handleCopyLink = async (format: MediaFormat) => {
    try {
      await navigator.clipboard.writeText(format.url);
      setCopiedId(format.id);
      onNotify("success", "Tautan unduhan berhasil disalin.");
      setTimeout(
        () => setCopiedId((prev) => (prev === format.id ? null : prev)),
        2000
      );
    } catch {
      onNotify("error", "Gagal menyalin tautan ke clipboard.");
    }
  };

  const handleClientAudioExtract = async () => {
    if (!extractableVideo?.audioProxyToken || isExtractingAudio) return;

    setIsExtractingAudio(true);
    setExtractProgress({
      stage: "fetching",
      label: "Mengambil media...",
      percent: 5,
    });

    try {
      const res = await extractAndDownloadAudio({
        proxyToken: extractableVideo.audioProxyToken,
        title,
        onProgress: (progress) => setExtractProgress(progress),
      });
      onAudioExtracted({ filename: res.filename, format: res.format });
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : "Gagal mengekstrak audio dari video.";
      onNotify("error", msg);
      setExtractProgress(null);
    } finally {
      setIsExtractingAudio(false);
    }
  };

  return (
    <div className="space-y-4 border-t border-green-400/70 pt-5 dark:border-green-500/50">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Pilihan format"
          className="inline-flex rounded-2xl border border-green-400 bg-white p-1 dark:border-green-500/70 dark:bg-slate-950 md:border-green-400/55 md:bg-slate-950/75"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "video"}
            disabled={videos.length === 0}
            onClick={() => setActiveTab("video")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition disabled:opacity-40 ${
              activeTab === "video"
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white md:bg-green-500/25 md:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200 md:text-slate-300 md:hover:text-white"
            }`}
          >
            <Film className="h-3.5 w-3.5" />
            Video ({videos.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "audio"}
            onClick={() => setActiveTab("audio")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === "audio"
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white md:bg-green-500/25 md:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200 md:text-slate-300 md:hover:text-white"
            }`}
          >
            <Music className="h-3.5 w-3.5" />
            Audio ({audios.length > 0 ? audios.length : "MP3"})
          </button>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 md:text-slate-300">
          {activeTab === "audio" && audios.length === 0
            ? platform === "youtube"
              ? "Ambil MP3 langsung dari sumber hanya saat dibutuhkan"
              : "Ekstraksi MP3 lokal di browser (maks. 40 MB)"
            : "Unduhan langsung dari sumber ke perangkatmu"}
        </p>
      </div>

      <div className="space-y-2.5">
        {activeTab === "video" && (
          <>
            {videos.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                Tidak ada format video yang tersedia. Buka tab Audio untuk mengunduh MP3.
              </div>
            ) : (
              videos.map((format) => {
                const sizeLabel = formatFileSize(format.fileSizeBytes);
                const showFallback = manualFallbackId === format.id;

                return (
                  <div
                    key={format.id}
                    className="flex flex-col gap-3 rounded-2xl border border-green-400 bg-white p-3.5 transition hover:border-green-500 hover:bg-green-50/30 dark:border-green-500/70 dark:bg-slate-950/60 dark:hover:border-green-400 dark:hover:bg-slate-950 md:border-green-400/55 md:bg-slate-900/75 md:hover:border-green-300/80 md:hover:bg-slate-900/90 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white md:text-white">
                          {format.label}
                        </span>
                        {format.isWatermarkFree && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-sky-700 dark:bg-sky-950 dark:text-sky-300 md:bg-sky-500/20 md:text-sky-300">
                            <Sparkles className="h-2.5 w-2.5" />
                            No WM
                          </span>
                        )}
                        {format.hasAudio !== false && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 md:bg-emerald-500/20 md:text-emerald-300">
                            <Volume2 className="h-2.5 w-2.5" />
                            Dengan Audio
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 md:text-slate-300">
                        <span className="rounded-md bg-slate-200/80 px-1.5 py-0.5 font-mono text-[11px] uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-300 md:bg-slate-800/90 md:text-slate-200">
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
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 md:border-slate-700/80 md:bg-slate-950/70 md:text-slate-200 md:hover:bg-slate-800"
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
                        className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 md:border-slate-700/80 md:bg-slate-950/70 md:text-slate-100 md:hover:bg-slate-800"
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
          </>
        )}

        {activeTab === "audio" && (
          <>
            {audios.length > 0 ? (
              audios.map((format) => {
                const sizeLabel = formatFileSize(format.fileSizeBytes);
                const showFallback = manualFallbackId === format.id;

                return (
                  <div
                    key={format.id}
                    className="flex flex-col gap-3 rounded-2xl border border-green-400 bg-white p-3.5 transition hover:border-green-500 hover:bg-green-50/30 dark:border-green-500/70 dark:bg-slate-950/60 dark:hover:border-green-400 dark:hover:bg-slate-950 md:border-green-400/55 md:bg-slate-900/75 md:hover:border-green-300/80 md:hover:bg-slate-900/90 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white md:text-white">
                        {format.label}
                      </span>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 md:text-slate-300">
                        <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 font-mono text-[11px] uppercase text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 md:bg-emerald-500/20 md:text-emerald-300">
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
                        title="Salin tautan audio"
                        aria-label="Salin tautan audio"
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
                        className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-500 active:scale-[0.98]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download Audio (MP3)
                      </button>
                    </div>
                  </div>
                );
              })
            ) : platform === "youtube" ? (
              <div className="flex flex-col gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30 md:border-emerald-500/40 md:bg-emerald-950/45 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold text-emerald-950 dark:text-emerald-100 md:text-emerald-100">
                    <Music className="h-4 w-4 text-emerald-600 dark:text-emerald-400 md:text-emerald-300" />
                    Ambil Audio MP3 (YouTube)
                  </h3>
                  <p className="text-xs leading-relaxed text-emerald-800/80 dark:text-emerald-200/80 md:text-emerald-200/85">
                    Untuk menghemat kuota API, tautan MP3 YouTube hanya diambil saat kamu
                    menekan tombol ini.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isFetchingYoutubeMp3}
                  onClick={onFetchYoutubeMp3}
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isFetchingYoutubeMp3 ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Mengambil MP3...
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4" />
                      Ambil Audio MP3
                    </>
                  )}
                </button>
              </div>
            ) : extractableVideo ? (
              <div className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/30 md:border-indigo-400/40 md:bg-indigo-950/45">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <h3 className="flex items-center gap-1.5 text-sm font-semibold text-indigo-950 dark:text-indigo-100 md:text-indigo-100">
                      <Wand2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400 md:text-indigo-300" />
                      Ekstrak Audio dari Video (MP3)
                    </h3>
                    <p className="text-xs leading-relaxed text-indigo-800/80 dark:text-indigo-200/80 md:text-indigo-200/85">
                      Diproses langsung di browsermu (tanpa menyimpan file di server, batas
                      maksimal 40 MB).
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isExtractingAudio}
                    onClick={handleClientAudioExtract}
                    className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white shadow-sm shadow-indigo-600/20 transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isExtractingAudio ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Memproses...
                      </>
                    ) : (
                      <>
                        <Music className="h-4 w-4" />
                        Ekstrak Audio MP3
                      </>
                    )}
                  </button>
                </div>

                {extractProgress && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-medium text-indigo-900 dark:text-indigo-200">
                      <span>{extractProgress.label}</span>
                      <span>{extractProgress.percent}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-indigo-200/70 dark:bg-indigo-950">
                      <div
                        className="h-full rounded-full bg-indigo-600 transition-all duration-200 dark:bg-indigo-400"
                        style={{ width: `${extractProgress.percent}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                Tidak ada trek audio yang dapat diekstrak dari media ini.
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
