"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, DownloadCloud, Share2 } from "lucide-react";
import type { HealthResponse } from "@/types/media";

interface HeaderProps {
  health?: HealthResponse | null;
  healthLoading?: boolean;
}

const APP_VERSION = "v2.0";

export function Header(_props: HeaderProps) {
  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    const shareUrl =
      typeof window !== "undefined"
        ? window.location.origin
        : "https://video-downloader-kappa-nine.vercel.app";

    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({
          title: "Video Downloader — Unduh Video & Audio MP3",
          text: "Download video HD & MP3 gratis tanpa ribet dari TikTok, Instagram, Facebook, X, dan YouTube!",
          url: shareUrl,
        });
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }
    } catch {
      // User cancelled share sheet or clipboard denied — ignore gracefully
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-green-400/45 bg-slate-950/55 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-green-500 text-white shadow-sm shadow-green-500/30">
            <DownloadCloud className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <p className="text-sm font-bold tracking-tight text-white">
              Video Downloader
            </p>
            <p className="text-[11px] font-medium text-slate-300">
              Cepat · Tanpa Simpan Data
            </p>
          </div>
        </Link>

        <div className="flex items-center gap-2.5">
          {/* App Version Badge */}
          <span
            title={`Video Downloader ${APP_VERSION}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-green-400/45 bg-slate-900/70 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-green-300"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-green-400 shadow-[0_0_8px_rgba(74,222,128,0.85)]" />
            {APP_VERSION}
          </span>

          {/* Quick Share Website Button */}
          <button
            type="button"
            onClick={handleShare}
            title={copied ? "Link web disalin!" : "Bagikan website ini"}
            aria-label={copied ? "Link web disalin" : "Bagikan website ini"}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-green-400/55 bg-slate-900/75 text-slate-100 transition hover:border-green-300 hover:bg-green-500/20 hover:text-green-300 active:scale-95"
          >
            {copied ? (
              <Check className="h-4 w-4 text-green-300" />
            ) : (
              <Share2 className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
