"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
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

  // Hard-lock scroll on mobile Chrome while on the landing page (restored on unmount/desktop)
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const sync = () => {
      if (mq.matches) {
        document.documentElement.style.overflow = "hidden";
        document.body.style.overflow = "hidden";
        document.documentElement.style.overscrollBehavior = "none";
        document.body.style.overscrollBehavior = "none";
      } else {
        document.documentElement.style.overflow = "";
        document.body.style.overflow = "";
        document.documentElement.style.overscrollBehavior = "";
        document.body.style.overscrollBehavior = "";
      }
    };
    sync();
    mq.addEventListener("change", sync);
    return () => {
      mq.removeEventListener("change", sync);
      document.documentElement.style.overflow = "";
      document.body.style.overflow = "";
      document.documentElement.style.overscrollBehavior = "";
      document.body.style.overscrollBehavior = "";
    };
  }, []);

  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden overscroll-none md:relative md:inset-auto md:min-h-screen md:overflow-visible">
      <DesktopLiveBackground />
      <Header />

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center gap-5 px-4 py-4 sm:gap-10 sm:px-6 sm:py-16">
        {/* Hero adapting harmoniously to both mobile moonlit & desktop sunset live wallpapers */}
        <section className="mx-auto max-w-2xl space-y-2.5 text-center sm:space-y-5">
          <h1
            className="animate-enter-smooth text-[26px] font-extrabold leading-tight tracking-tight text-white drop-shadow-[0_2px_16px_rgba(0,0,0,0.85)] sm:text-5xl"
            style={{ animationDelay: "40ms" }}
          >
            Unduh Video &amp; Audio MP3{" "}
            <span className="bg-gradient-to-r from-green-300 to-emerald-300 bg-clip-text text-transparent">
              dalam Sekali Klik
            </span>
          </h1>

          <p
            className="animate-enter-smooth text-[13px] leading-snug text-slate-100/95 drop-shadow-[0_1px_10px_rgba(0,0,0,0.9)] sm:text-base sm:leading-relaxed"
            style={{ animationDelay: "150ms" }}
          >
            Tempel tautan dari TikTok, Instagram, Facebook, X, atau YouTube —
            langsung dapatkan file HD dan MP3 bersih dari browsermu.
          </p>

          <div
            className="animate-enter-smooth pt-1 sm:pt-2"
            style={{ animationDelay: "250ms" }}
          >
            <Link
              href="/download"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl border border-green-400/90 bg-green-500 px-7 text-sm font-semibold text-white shadow-lg shadow-green-500/30 transition hover:-translate-y-0.5 hover:bg-green-600 active:scale-[0.98] sm:h-12 sm:px-8"
            >
              Mulai Download
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>

        {/* 3 Frosted Glass Feature Cards (compact on mobile to fit 100dvh, spacious on desktop) */}
        <section className="grid gap-2.5 sm:grid-cols-3 sm:gap-4">
          {FEATURES.map(({ icon: Icon, title, description }, index) => (
            <div
              key={title}
              className="animate-enter-smooth flex items-start gap-3 rounded-2xl border border-green-400/60 bg-slate-950/58 p-3.5 shadow-xl shadow-black/30 backdrop-blur-md transition hover:-translate-y-0.5 hover:border-green-300/90 hover:bg-slate-950/70 sm:block sm:p-5"
              style={{ animationDelay: `${340 + index * 95}ms` }}
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-green-400/50 bg-green-500/15 text-green-300 sm:mb-3 sm:h-10 sm:w-10">
                <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-[13px] font-semibold text-white drop-shadow-[0_1px_6px_rgba(0,0,0,0.65)] sm:text-sm">
                  {title}
                </h2>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-200/90 sm:mt-1.5 sm:text-xs sm:leading-relaxed">
                  {description}
                </p>
              </div>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t border-green-400/45 bg-slate-950/55 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl flex-col items-center justify-between gap-1 px-4 py-3 text-[11px] text-slate-200/85 sm:flex-row sm:gap-2 sm:px-6 sm:py-5 sm:text-xs">
          <p>
            © {new Date().getFullYear()} Video Downloader - dikembangkan oleh ALengine -web.app
          </p>
          <button
            type="button"
            onClick={() => setLegalOpen(true)}
            className="font-medium text-slate-100 underline-offset-4 transition hover:text-green-300 hover:underline"
          >
            Ketentuan Penggunaan &amp; DMCA
          </button>
        </div>
      </footer>

      {/* Floating Feedback Button */}
      <button
        type="button"
        onClick={() => setFeedbackOpen(true)}
        className="fixed bottom-16 right-4 z-40 inline-flex items-center gap-1.5 rounded-full border border-green-400/75 bg-slate-950/65 px-3.5 py-2 text-xs font-semibold text-green-300 shadow-lg shadow-black/35 backdrop-blur-md transition hover:-translate-y-0.5 hover:bg-green-500 hover:text-white active:scale-95 sm:bottom-20 sm:right-6 sm:gap-2 sm:px-4 sm:py-2.5 sm:text-sm"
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
