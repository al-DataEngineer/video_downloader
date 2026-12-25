"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MessageSquarePlus } from "lucide-react";
import { AdSlot } from "@/components/AdSlot";
import { DesktopLiveBackground } from "@/components/DesktopLiveBackground";
import { DonationButton } from "@/components/DonationButton";
import { ErrorBanner } from "@/components/ErrorBanner";
import { FeedbackModal } from "@/components/FeedbackModal";
import { FormatTabs } from "@/components/FormatTabs";
import { Header } from "@/components/Header";
import { LegalModal } from "@/components/LegalModal";
import { ResultSkeleton } from "@/components/ResultSkeleton";
import { Toast, type ToastMessage, type ToastTone } from "@/components/Toast";
import { UrlForm } from "@/components/UrlForm";
import { VideoCard } from "@/components/VideoCard";
import {
  clearSessionMediaCache,
  ClientApiError,
  extractMedia,
} from "@/lib/client/api";
import type {
  MediaFormat,
  NormalizedMediaResult,
} from "@/types/media";

const AUTO_CLEAR_DELAY_MS = 4500;
const AUDIO_EXTRACT_CLEAR_DELAY_MS = 1500;

export default function HomePage() {
  const [url, setUrl] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isFetchingYoutubeMp3, setIsFetchingYoutubeMp3] = useState(false);
  const [fetchingYoutubeQuality, setFetchingYoutubeQuality] = useState<
    string | null
  >(null);
  const [result, setResult] = useState<NormalizedMediaResult | null>(null);
  const [cacheStatus, setCacheStatus] = useState<"hit" | "coalesced" | "miss">("miss");
  const [errorState, setErrorState] = useState<{
    message: string;
    code?: string;
    retryable?: boolean;
  } | null>(null);

  const [legalOpen, setLegalOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [autoClearCountdown, setAutoClearCountdown] = useState<number | null>(null);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const countdownIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const notify = useCallback((tone: ToastTone, text: string) => {
    setToast({ id: Date.now(), tone, text });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 4000);
  }, []);

  const cancelAutoClear = useCallback(() => {
    if (clearTimerRef.current) {
      clearTimeout(clearTimerRef.current);
      clearTimerRef.current = null;
    }
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    setAutoClearCountdown(null);
  }, []);

  const resetAll = useCallback(
    (options?: { showToast?: boolean }) => {
      cancelAutoClear();
      setUrl("");
      setResult(null);
      setErrorState(null);
      setCacheStatus("miss");
      clearSessionMediaCache();
      if (options?.showToast) {
        notify("info", "Form & hasil dibersihkan otomatis demi privasimu.");
      }
    },
    [cancelAutoClear, notify]
  );

  useEffect(() => {
    return () => {
      cancelAutoClear();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [cancelAutoClear]);

  const handleExtract = useCallback(
    async (bypassSessionCache = false) => {
      const targetUrl = url.trim();
      if (!targetUrl) return;

      cancelAutoClear();
      setIsLoading(true);
      setErrorState(null);

      try {
        const response = await extractMedia(targetUrl, {
          website: honeypot,
          bypassSessionCache,
        });
        setResult(response.data);
        setCacheStatus(response.meta.cacheStatus);
      } catch (error) {
        setResult(null);
        if (error instanceof ClientApiError) {
          setErrorState({
            message: error.message,
            code: error.code,
            retryable: error.retryable,
          });
        } else {
          setErrorState({
            message: "Terjadi kesalahan tidak terduga. Silakan coba lagi.",
            retryable: true,
          });
        }
      } finally {
        setIsLoading(false);
      }
    },
    [cancelAutoClear, honeypot, url]
  );

  const scheduleAutoClear = useCallback(
    (delayMs: number, messageText: string) => {
      cancelAutoClear();
      notify("success", messageText);

      let secondsLeft = Math.max(1, Math.ceil(delayMs / 1000));
      setAutoClearCountdown(secondsLeft);

      countdownIntervalRef.current = setInterval(() => {
        secondsLeft -= 1;
        if (secondsLeft > 0) {
          setAutoClearCountdown(secondsLeft);
        }
      }, 1000);

      clearTimerRef.current = setTimeout(() => {
        resetAll({ showToast: true });
      }, delayMs);
    },
    [cancelAutoClear, notify, resetAll]
  );

  const handleDownloadStarted = useCallback(
    (format: MediaFormat) => {
      scheduleAutoClear(
        AUTO_CLEAR_DELAY_MS,
        `Unduhan ${format.quality} (${format.container.toUpperCase()}) dimulai. Form akan dibersihkan otomatis.`
      );
    },
    [scheduleAutoClear]
  );

  const handleAudioExtracted = useCallback(
    (extracted: { filename: string; format: "mp3" | "wav" }) => {
      scheduleAutoClear(
        AUDIO_EXTRACT_CLEAR_DELAY_MS,
        `Audio ${extracted.format.toUpperCase()} siap & diunduh (${extracted.filename}). Membersihkan form...`
      );
    },
    [scheduleAutoClear]
  );

  const handleFetchYoutubeQuality = useCallback(
    async (quality: "2160p" | "1440p" | "1080p" | "720p" | "480p" | "360p") => {
      if (!result || fetchingYoutubeQuality) return;

      // Client-side cache: skip API call if this resolution is already loaded
      const alreadyExists = result.formats.some(
        (f) => f.kind === "video" && f.quality.toLowerCase().includes(quality)
      );
      if (alreadyExists) {
        notify("info", `Resolusi ${quality} sudah siap diunduh.`);
        return;
      }

      setFetchingYoutubeQuality(quality);
      try {
        const response = await extractMedia(result.sourceUrl, {
          website: honeypot,
          requestedFormat: quality,
        });
        const newVideos = response.data.formats.filter(
          (f) => f.kind === "video"
        );
        if (newVideos.length === 0) {
          notify("error", `Resolusi ${quality} tidak tersedia untuk video ini.`);
          return;
        }
        setResult((prev) => {
          if (!prev) return prev;
          const existingUrls = new Set(prev.formats.map((f) => f.url));
          const uniqueVideos = newVideos.filter(
            (v) => !existingUrls.has(v.url)
          );
          if (uniqueVideos.length === 0) return prev;
          return {
            ...prev,
            formats: [...prev.formats, ...uniqueVideos],
          };
        });
        notify("success", `Resolusi ${quality} siap diunduh!`);
      } catch (error) {
        const msg =
          error instanceof ClientApiError
            ? error.message
            : `Resolusi ${quality} tidak tersedia untuk video ini.`;
        notify("error", msg);
      } finally {
        setFetchingYoutubeQuality(null);
      }
    },
    [fetchingYoutubeQuality, honeypot, notify, result]
  );

  const handleFetchYoutubeMp3 = useCallback(async () => {
    if (!result || isFetchingYoutubeMp3) return;
    setIsFetchingYoutubeMp3(true);
    try {
      const response = await extractMedia(result.sourceUrl, {
        website: honeypot,
        requestedFormat: "mp3",
      });
      const newAudios = response.data.formats.filter((f) => f.kind === "audio");
      if (newAudios.length === 0) {
        notify("error", "API tidak mengembalikan tautan MP3 untuk video ini.");
        return;
      }
      setResult((prev) => {
        if (!prev) return prev;
        const existingUrls = new Set(prev.formats.map((f) => f.url));
        const uniqueAudios = newAudios.filter((a) => !existingUrls.has(a.url));
        return {
          ...prev,
          formats: [...prev.formats, ...uniqueAudios],
        };
      });
      notify("success", "Audio MP3 YouTube siap diunduh!");
    } catch (error) {
      const msg =
        error instanceof ClientApiError
          ? error.message
          : "Gagal mengambil audio MP3 YouTube.";
      notify("error", msg);
    } finally {
      setIsFetchingYoutubeMp3(false);
    }
  }, [honeypot, isFetchingYoutubeMp3, notify, result]);

  const hasDynamicContent = isLoading || Boolean(result) || Boolean(errorState);

  return (
    <div
      className={`relative flex flex-col ${
        hasDynamicContent
          ? "min-h-[100dvh]"
          : "h-[100dvh] max-h-[100dvh] overflow-clip"
      }`}
    >
      <div
        className={`pointer-events-none -z-10 overflow-clip ${
          hasDynamicContent ? "fixed inset-0" : "absolute inset-0 md:fixed"
        }`}
      >
        <DesktopLiveBackground />
      </div>
      <Header onOpenFeedback={() => setFeedbackOpen(true)} />

      <main
        className={`mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 sm:px-6 ${
          hasDynamicContent
            ? "py-6 sm:py-10"
            : "justify-center py-4 sm:py-12"
        }`}
      >
        <section className="animate-enter-smooth mx-auto max-w-2xl space-y-3 text-center" style={{ animationDelay: "40ms" }}>
          <h1 className="text-3xl font-extrabold tracking-tight text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.85)] sm:text-4xl">
            Unduh Video &amp; Audio{" "}
            <span className="bg-gradient-to-r from-green-300 to-emerald-400 bg-clip-text text-transparent">
              Dalam Sekali Klik
            </span>
          </h1>
          <p className="text-sm leading-relaxed text-slate-100/95 drop-shadow-[0_1px_10px_rgba(0,0,0,0.9)] sm:text-base">
            Tempel tautan publik dari TikTok, Instagram, Facebook, X/Twitter,
            atau YouTube untuk menyimpan kualitas HD maupun MP3 bersih.
          </p>
        </section>

        <section className="animate-enter-smooth" style={{ animationDelay: "150ms" }}>
          <UrlForm
            url={url}
            honeypot={honeypot}
            isLoading={isLoading}
            onUrlChange={(value) => {
              setUrl(value);
              if (errorState) setErrorState(null);
            }}
            onHoneypotChange={setHoneypot}
            onSubmit={() => handleExtract(false)}
            onClear={() => resetAll()}
            onPasteError={(msg) => notify("error", msg)}
          />
        </section>

        {errorState && (
          <section className="animate-fade-in">
            <ErrorBanner
              message={errorState.message}
              code={errorState.code}
              retryable={errorState.retryable}
              onRetry={() => handleExtract(true)}
            />
          </section>
        )}

        {isLoading && (
          <section>
            <ResultSkeleton />
          </section>
        )}

        {!isLoading && result && (
          <section className="animate-fade-in space-y-5 rounded-3xl border border-green-400/60 bg-slate-950/70 p-5 shadow-2xl shadow-black/40 backdrop-blur-md sm:p-6">
            {autoClearCountdown !== null && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
                <span>
                  Unduhan dimulai. Hasil &amp; kolom input akan dibersihkan otomatis
                  dalam <strong>{autoClearCountdown} detik</strong>.
                </span>
                <button
                  type="button"
                  onClick={cancelAutoClear}
                  className="font-semibold underline underline-offset-2 hover:opacity-80"
                >
                  Batalkan
                </button>
              </div>
            )}

            <VideoCard
              media={result}
              cacheStatus={cacheStatus}
              onReset={() => resetAll()}
              onNotify={notify}
            />

            <FormatTabs
              title={result.title}
              platform={result.platform}
              formats={result.formats}
              availableQualities={result.availableQualities}
              fetchingYoutubeQuality={fetchingYoutubeQuality}
              onFetchYoutubeQuality={handleFetchYoutubeQuality}
              isFetchingYoutubeMp3={isFetchingYoutubeMp3}
              onFetchYoutubeMp3={handleFetchYoutubeMp3}
              onDownloadStarted={handleDownloadStarted}
              onAudioExtracted={handleAudioExtracted}
              onNotify={notify}
            />
          </section>
        )}

        {/* Slot 1: di bawah hasil unduhan (atau di bawah form saat belum ada hasil). Hidden saat iklan nonaktif. */}
        <AdSlot placement="below-result" />

      </main>

      {/* Slot 2: di bagian bawah halaman di atas footer. Hidden saat iklan nonaktif. */}
      <div className="mx-auto w-full max-w-4xl px-4 pb-4 empty:hidden sm:px-6">
        <AdSlot placement="above-footer" />
      </div>

      <footer className="border-t border-green-400/45 bg-slate-950/55 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-slate-200/85 sm:flex-row sm:px-6">
          <p>
            © {new Date().getFullYear()} Video Downloader - dikembangkan oleh ALengine -web.app
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <DonationButton variant="inline" className="md:hidden" />
            <button
              type="button"
              onClick={() => setLegalOpen(true)}
              className="font-medium text-slate-100 underline-offset-4 transition hover:text-green-300 hover:underline"
            >
              Ketentuan Penggunaan &amp; DMCA
            </button>
          </div>
        </div>
      </footer>

      {/* Floating Feedback & Donation Buttons (desktop only; mobile uses navbar/footer) */}
      <div className="hidden md:fixed md:bottom-24 md:right-6 md:z-40 md:flex md:flex-col md:items-end md:gap-2.5">
        <DonationButton variant="pill" />
        <button
          type="button"
          onClick={() => setFeedbackOpen(true)}
          className="inline-flex items-center gap-2 rounded-full border border-green-400/75 bg-slate-950/65 px-4 py-2.5 text-sm font-semibold text-green-300 shadow-lg shadow-black/35 backdrop-blur-md transition hover:-translate-y-0.5 hover:bg-green-500 hover:text-white active:scale-95"
        >
          <MessageSquarePlus className="h-4 w-4" />
          <span>Kasih Masukan Anda</span>
        </button>
      </div>

      <FeedbackModal
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        onNotify={notify}
      />
      <LegalModal open={legalOpen} onClose={() => setLegalOpen(false)} />
      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
