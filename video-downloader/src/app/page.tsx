"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  DownloadCloud,
  MessageSquarePlus,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { DesktopLiveBackground } from "@/components/DesktopLiveBackground";
import { FeedbackModal } from "@/components/FeedbackModal";
import { Header } from "@/components/Header";
import { LegalModal } from "@/components/LegalModal";
import { Toast, type ToastMessage, type ToastTone } from "@/components/Toast";

const FEATURES = [
  {
    icon: Zap,
    title: "Cepat & Kualitas HD",
    description:
      "Proses instan untuk mendapatkan tautan unduhan beresolusi tinggi dan bersih.",
  },
  {
    icon: ShieldCheck,
    title: "Privasi Terjamin",
    description:
      "Tidak menyimpan file media maupun riwayat tautan Anda. Data otomatis dibersihkan.",
  },
  {
    icon: Sparkles,
    title: "Video & Audio MP3",
    description:
      "Simpan video maupun audio MP3 dengan mudah, lengkap dengan opsi buka & salin tautan.",
  },
] as const;

export default function LandingPage() {
  const [legalOpen, setLegalOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const notify = (tone: ToastTone, text: string) => {
    setToast({ id: Date.now(), tone, text });
    setTimeout(() => setToast(null), 4000);
  };

  return (
    <div className="relative flex min-h-screen flex-col">
      <DesktopLiveBackground />
      <Header />

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center gap-10 px-4 py-12 sm:px-6 sm:py-16">
        {/* Simple Hero adapting cleanly to desktop live wallpaper */}
        <section className="mx-auto max-w-2xl space-y-5 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-green-400/80 bg-white/90 px-4 py-1.5 text-xs font-semibold text-green-700 shadow-sm backdrop-blur-md dark:border-green-500/70 dark:bg-slate-900/85 dark:text-green-300 md:border-green-400/60 md:bg-slate-950/55 md:text-green-300 md:shadow-lg md:shadow-black/25">
            <DownloadCloud className="h-3.5 w-3.5" />
            100% Gratis · Tanpa Login · Tanpa Aplikasi
          </div>

          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white md:text-white md:drop-shadow-[0_2px_16px_rgba(0,0,0,0.85)] sm:text-5xl">
            Unduh Video &amp; Audio MP3{" "}
            <span className="bg-gradient-to-r from-green-500 to-emerald-600 bg-clip-text text-transparent md:from-green-300 md:to-emerald-300">
              dalam Sekali Klik
            </span>
          </h1>

          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300 md:text-slate-100/95 md:drop-shadow-[0_1px_10px_rgba(0,0,0,0.9)] sm:text-base">
            Tempel tautan dari TikTok, Instagram, Facebook, X, atau YouTube —
            langsung dapatkan file HD dan MP3 bersih dari browsermu.
          </p>

          <div className="pt-2">
            <Link
              href="/download"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl border border-green-400 bg-green-500 px-8 text-sm font-semibold text-white shadow-lg shadow-green-500/30 transition hover:-translate-y-0.5 hover:bg-green-600 active:scale-[0.98]"
            >
              Mulai Download
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>

        {/* 3 Feature Cards: clean white on mobile, frosted glass on desktop live background */}
        <section className="grid gap-4 sm:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, description }) => (
            <div
              key={title}
              className="rounded-2xl border-2 border-green-400 bg-white/95 p-5 shadow-sm shadow-green-500/10 backdrop-blur-md transition hover:-translate-y-0.5 hover:border-green-500 dark:border-green-500/70 dark:bg-slate-900/85 dark:shadow-none md:border-green-400/65 md:bg-slate-950/55 md:shadow-xl md:shadow-black/30 md:hover:border-green-300/90 md:hover:bg-slate-950/68"
            >
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-green-400/60 bg-green-50 text-green-600 dark:border-green-500/50 dark:bg-green-950/60 dark:text-green-400 md:border-green-400/50 md:bg-green-500/15 md:text-green-300">
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white md:text-white md:drop-shadow-[0_1px_6px_rgba(0,0,0,0.65)]">
                {title}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400 md:text-slate-200/90">
                {description}
              </p>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t-2 border-green-400 bg-white/95 backdrop-blur-md dark:border-green-500/80 dark:bg-slate-950/80 md:border-green-400/45 md:bg-slate-950/55">
        <div className="mx-auto flex max-w-4xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-slate-500 dark:text-slate-400 md:text-slate-200/85 sm:flex-row sm:px-6">
          <p>
            © {new Date().getFullYear()} Video Downloader - dikembangkan oleh ALengine -web.app
          </p>
          <button
            type="button"
            onClick={() => setLegalOpen(true)}
            className="font-medium text-slate-600 underline-offset-4 transition hover:text-slate-900 hover:underline dark:text-slate-300 dark:hover:text-white md:text-slate-100 md:hover:text-green-300"
          >
            Ketentuan Penggunaan &amp; DMCA
          </button>
        </div>
      </footer>

      {/* Floating Feedback Button */}
      <button
        type="button"
        onClick={() => setFeedbackOpen(true)}
        className="fixed bottom-16 right-5 z-40 inline-flex items-center gap-2 rounded-full border-2 border-green-400 bg-white/95 px-4 py-2.5 text-xs font-semibold text-green-700 shadow-lg shadow-green-500/20 backdrop-blur-md transition hover:-translate-y-0.5 hover:bg-green-500 hover:text-white active:scale-95 dark:border-green-500 dark:bg-slate-900 dark:text-green-300 dark:hover:bg-green-500 dark:hover:text-white md:border-green-400/75 md:bg-slate-950/65 md:text-green-300 md:hover:bg-green-500 md:hover:text-white sm:bottom-20 sm:right-6 sm:text-sm"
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
