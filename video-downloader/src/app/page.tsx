"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MessageSquarePlus, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { DesktopLiveBackground } from "@/components/DesktopLiveBackground";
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

  return (
    <div className="relative flex min-h-screen flex-col">
      <DesktopLiveBackground />
      <Header />

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 sm:py-12">
        <section className="mx-auto max-w-2xl space-y-3 text-center">
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white md:text-white md:drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)] sm:text-4xl">
            Unduh Video &amp; Audio{" "}
            <span className="bg-gradient-to-r from-green-500 to-emerald-600 bg-clip-text text-transparent md:from-green-300 md:to-emerald-400">
              Dalam Sekali Klik
            </span>
          </h1>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400 md:text-slate-100 md:drop-shadow-[0_1px_8px_rgba(0,0,0,0.9)] sm:text-base">
            Tempel tautan publik dari TikTok, Instagram, Facebook, X/Twitter,
            atau YouTube untuk menyimpan kualitas HD maupun MP3 bersih.
          </p>
        </section>

        <section>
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
          <section className="animate-fade-in space-y-5 rounded-3xl border-2 border-green-400 bg-white p-5 shadow-sm shadow-green-500/10 dark:border-green-500/80 dark:bg-slate-900 dark:shadow-none sm:p-6">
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
              isFetchingYoutubeMp3={isFetchingYoutubeMp3}
              onFetchYoutubeMp3={handleFetchYoutubeMp3}
              onDownloadStarted={handleDownloadStarted}
              onAudioExtracted={handleAudioExtracted}
              onNotify={notify}
            />
          </section>
        )}

        <section className="mt-2 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-green-400 bg-white p-5 transition hover:border-green-500 hover:shadow-sm hover:shadow-green-500/10 dark:border-green-500/70 dark:bg-slate-900/60 dark:hover:border-green-400">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-green-400/60 bg-green-50 text-green-600 dark:border-green-500/50 dark:bg-green-950/60 dark:text-green-400">
              <Zap className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Cepat &amp; Kualitas HD
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Proses instan untuk mendapatkan tautan unduhan beresolusi tinggi dan bersih.
            </p>
          </div>
          <div className="rounded-2xl border border-green-400 bg-white p-5 transition hover:border-green-500 hover:shadow-sm hover:shadow-green-500/10 dark:border-green-500/70 dark:bg-slate-900/60 dark:hover:border-green-400">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-green-400/60 bg-green-50 text-green-600 dark:border-green-500/50 dark:bg-green-950/60 dark:text-green-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Privasi Terjamin
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Tidak menyimpan file media maupun riwayat tautan Anda. Data otomatis dibersihkan.
            </p>
          </div>
          <div className="rounded-2xl border border-green-400 bg-white p-5 transition hover:border-green-500 hover:shadow-sm hover:shadow-green-500/10 dark:border-green-500/70 dark:bg-slate-900/60 dark:hover:border-green-400">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-green-400/60 bg-green-50 text-green-600 dark:border-green-500/50 dark:bg-green-950/60 dark:text-green-400">
              <Sparkles className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Video &amp; Audio MP3
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Simpan video maupun audio MP3 dengan mudah, lengkap dengan opsi buka &amp; salin tautan.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t-2 border-green-400 bg-white dark:border-green-500/80 dark:bg-slate-950/80">
        <div className="mx-auto flex max-w-4xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-slate-500 dark:text-slate-400 sm:flex-row sm:px-6">
          <p>
            © {new Date().getFullYear()} Video Downloader - dikembangkan oleh ALengine -web.app
          </p>
          <button
            type="button"
            onClick={() => setLegalOpen(true)}
            className="font-medium text-slate-600 underline-offset-4 transition hover:text-slate-900 hover:underline dark:text-slate-300 dark:hover:text-white"
          >
            Ketentuan Penggunaan &amp; DMCA
          </button>
        </div>
      </footer>

      {/* Floating Feedback Button */}
      <button
        type="button"
        onClick={() => setFeedbackOpen(true)}
        className="fixed bottom-16 right-5 z-40 inline-flex items-center gap-2 rounded-full border-2 border-green-400 bg-white px-4 py-2.5 text-xs font-semibold text-green-700 shadow-lg shadow-green-500/20 transition hover:-translate-y-0.5 hover:bg-green-500 hover:text-white active:scale-95 dark:border-green-500 dark:bg-slate-900 dark:text-green-300 dark:hover:bg-green-500 dark:hover:text-white sm:bottom-20 sm:right-6 sm:text-sm"
      >
        <MessageSquarePlus className="h-4 w-4" />
        <span>Kasih Masukan Anda</span>
      </button>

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
