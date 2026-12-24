"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, DownloadCloud, MessageSquarePlus, Share2 } from "lucide-react";
import type { HealthResponse } from "@/types/media";

interface HeaderProps {
  health?: HealthResponse | null;
  healthLoading?: boolean;
  onOpenFeedback?: () => void;
}

const APP_VERSION = "v2.1";

async function copyTextReliable(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function Header({ onOpenFeedback }: HeaderProps) {
  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    const shareUrl =
      typeof window !== "undefined"
        ? window.location.origin
        : "https://video-downloader-kappa-nine.vercel.app";

    const isMobile =
      typeof navigator !== "undefined" &&
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

    // On mobile phones, open native share sheet (WhatsApp, IG, Telegram, etc.)
    if (
      isMobile &&
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function"
    ) {
      try {
        await navigator.share({
          title: "Video Downloader — Unduh Video & Audio MP3",
          text: "Download video HD & MP3 gratis tanpa ribet dari TikTok, Instagram, Facebook, X, dan YouTube!",
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        // Fallback to copying link if share fails unexpectedly
      }
    }

    // On desktop (or fallback), reliably copy website URL to clipboard
    const ok = await copyTextReliable(shareUrl);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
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

        <div className="relative flex items-center gap-2.5">
          {/* App Version Badge */}
          <span
            title={`Video Downloader ${APP_VERSION}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-green-400/45 bg-slate-900/70 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-green-300"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-green-400 shadow-[0_0_8px_rgba(74,222,128,0.85)]" />
            {APP_VERSION}
          </span>

          {/* Mobile Feedback Icon Button (replaces floating button on phones) */}
          {onOpenFeedback && (
            <button
              type="button"
              onClick={onOpenFeedback}
              title="Kasih Masukan Anda"
              aria-label="Kasih Masukan Anda"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-green-400/55 bg-slate-900/75 text-green-300 transition hover:border-green-300 hover:bg-green-500/20 active:scale-95 md:hidden"
            >
              <MessageSquarePlus className="h-4 w-4" />
            </button>
          )}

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

          {/* Subtle confirmation pill on desktop copy */}
          {copied && (
            <span className="animate-fade-in pointer-events-none absolute -bottom-9 right-0 whitespace-nowrap rounded-lg border border-green-400/55 bg-slate-950/90 px-2.5 py-1 text-[11px] font-semibold text-green-300 shadow-lg backdrop-blur-md">
              Link disalin!
            </span>
          )}
        </div>
      </div>
    </header>
  );
}
