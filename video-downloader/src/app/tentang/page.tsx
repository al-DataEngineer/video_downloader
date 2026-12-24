import Link from "next/link";
import { ArrowRight, DownloadCloud, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { DesktopLiveBackground } from "@/components/DesktopLiveBackground";
import { Header } from "@/components/Header";

export const metadata = {
  title: "Tentang — Video Downloader",
  description:
    "Unduh video HD dan audio MP3 dari TikTok, Instagram, Facebook, X, dan YouTube dengan cepat, aman, dan tanpa menyimpan data.",
};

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
  return (
    <div className="relative flex min-h-screen flex-col">
      <DesktopLiveBackground />
      <Header />

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center gap-10 px-4 py-12 sm:px-6 sm:py-16">
        {/* Simple Hero */}
        <section className="mx-auto max-w-2xl text-center space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-green-400/80 bg-white/95 px-3.5 py-1 text-xs font-semibold text-green-700 shadow-sm dark:border-green-500/70 dark:bg-slate-900/90 dark:text-green-300">
            <DownloadCloud className="h-3.5 w-3.5" />
            100% Gratis · Tanpa Login · Tanpa Aplikasi
          </div>

          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-5xl">
            Unduh Video &amp; Audio MP3{" "}
            <span className="text-green-500">dalam Sekali Klik</span>
          </h1>

          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
            Tempel tautan dari TikTok, Instagram, Facebook, X, atau YouTube —
            langsung dapatkan file HD dan MP3 bersih dari browsermu.
          </p>

          <div className="pt-2">
            <Link
              href="/"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl border border-green-500 bg-green-500 px-7 text-sm font-semibold text-white shadow-md shadow-green-500/25 transition hover:-translate-y-0.5 hover:bg-green-600 active:scale-[0.98]"
            >
              Mulai Download
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>

        {/* 3 Feature Cards (moved here from main download page) */}
        <section className="grid gap-4 sm:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, description }) => (
            <div
              key={title}
              className="rounded-2xl border-2 border-green-400 bg-white p-5 shadow-sm shadow-green-500/10 transition hover:border-green-500 dark:border-green-500/70 dark:bg-slate-900/90 dark:shadow-none dark:hover:border-green-400"
            >
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-green-400/60 bg-green-50 text-green-600 dark:border-green-500/50 dark:bg-green-950/60 dark:text-green-400">
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {title}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {description}
              </p>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t-2 border-green-400 bg-white dark:border-green-500/80 dark:bg-slate-950/80">
        <div className="mx-auto flex max-w-4xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-slate-500 dark:text-slate-400 sm:flex-row sm:px-6">
          <p>
            © {new Date().getFullYear()} Video Downloader - dikembangkan oleh ALengine -web.app
          </p>
          <Link
            href="/"
            className="font-medium text-slate-600 underline-offset-4 transition hover:text-slate-900 hover:underline dark:text-slate-300 dark:hover:text-white"
          >
            Kembali ke Downloader
          </Link>
        </div>
      </footer>
    </div>
  );
}

