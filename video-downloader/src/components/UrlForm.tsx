"use client";

import { FormEvent, useRef } from "react";
import { ClipboardPaste, Link2, Loader2, Search, X } from "lucide-react";
import {
  detectPlatformClient,
  PLATFORM_META,
  SUPPORTED_PLATFORMS,
} from "@/lib/client/platform";

interface UrlFormProps {
  url: string;
  honeypot: string;
  isLoading: boolean;
  onUrlChange: (value: string) => void;
  onHoneypotChange: (value: string) => void;
  onSubmit: () => void;
  onClear: () => void;
  onPasteError: (msg: string) => void;
}

export function UrlForm({
  url,
  honeypot,
  isLoading,
  onUrlChange,
  onHoneypotChange,
  onSubmit,
  onClear,
  onPasteError,
}: UrlFormProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const detectedPlatform = detectPlatformClient(url);
  const platformMeta = PLATFORM_META[detectedPlatform];

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!url.trim() || isLoading) return;
    onSubmit();
  };

  const handlePaste = async () => {
    try {
      if (!navigator.clipboard?.readText) {
        onPasteError("Browser tidak mengizinkan akses clipboard otomatis. Gunakan Ctrl+V.");
        inputRef.current?.focus();
        return;
      }
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        onUrlChange(text.trim());
        inputRef.current?.focus();
      } else {
        onPasteError("Clipboard sedang kosong.");
      }
    } catch {
      onPasteError("Izin clipboard ditolak. Silakan tempel tautan secara manual.");
      inputRef.current?.focus();
    }
  };

  return (
    <div className="rounded-3xl border-2 border-green-400 bg-white p-4 shadow-sm shadow-green-500/10 dark:border-green-500/80 dark:bg-slate-900/90 dark:shadow-none md:border-green-400/60 md:bg-slate-950/65 md:shadow-2xl md:shadow-black/40 md:backdrop-blur-md sm:p-6">
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {/* Honeypot anti-bot field (hidden from real users) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-[9999px] h-0 w-0 overflow-hidden opacity-0"
        >
          <label htmlFor="website-field">Website</label>
          <input
            id="website-field"
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={honeypot}
            onChange={(e) => onHoneypotChange(e.target.value)}
          />
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex flex-1 items-center">
            <span className="pointer-events-none absolute left-3.5 text-slate-400 dark:text-slate-500 md:text-slate-300">
              <Link2 className="h-5 w-5" />
            </span>
            <input
              ref={inputRef}
              type="url"
              inputMode="url"
              value={url}
              onChange={(e) => onUrlChange(e.target.value)}
              disabled={isLoading}
              placeholder="Tempel tautan video TikTok, Instagram, Facebook, X, atau YouTube..."
              aria-label="Tautan video"
              className="h-12 w-full rounded-2xl border border-green-400 bg-white pl-11 pr-24 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-green-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-green-400/25 disabled:opacity-60 dark:border-green-500/70 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-green-400 dark:focus:bg-slate-900 md:border-green-400/55 md:bg-slate-950/70 md:text-white md:placeholder:text-slate-400 md:focus:border-green-300 md:focus:bg-slate-950/85"
            />
            <div className="absolute right-2 flex items-center gap-1">
              {url ? (
                <button
                  type="button"
                  onClick={() => {
                    onClear();
                    inputRef.current?.focus();
                  }}
                  disabled={isLoading}
                  aria-label="Hapus tautan"
                  className="inline-flex h-8 items-center gap-1 rounded-xl px-2 text-xs font-medium text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                >
                  <X className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Hapus</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handlePaste}
                  disabled={isLoading}
                  className="inline-flex h-8 items-center gap-1 rounded-xl border border-green-400 bg-white px-2.5 text-xs font-medium text-green-700 transition hover:bg-green-50 dark:border-green-500/70 dark:bg-slate-800 dark:text-green-300 dark:hover:bg-slate-700 md:border-green-400/60 md:bg-slate-900/80 md:text-green-300 md:hover:bg-green-500/20"
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  Tempel
                </button>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={!url.trim() || isLoading}
            className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-2xl border border-green-500 bg-green-500 px-6 text-sm font-semibold text-white shadow-sm shadow-green-500/25 transition hover:bg-green-600 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Memproses...
              </>
            ) : (
              <>
                <Search className="h-4 w-4" />
                Ambil Video
              </>
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-slate-500 dark:text-slate-400 md:text-slate-200/85">Mendukung:</span>
            {SUPPORTED_PLATFORMS.map((platform) => {
              const isActive = detectedPlatform === platform.id;
              return (
                <span
                  key={platform.id}
                  className={`rounded-full border px-2.5 py-0.5 font-medium transition ${
                    isActive
                      ? `${platform.badgeClass} scale-[1.03] shadow-sm`
                      : "border-green-400/80 bg-white text-slate-700 dark:border-green-500/60 dark:bg-slate-950 dark:text-slate-300 md:border-green-400/45 md:bg-slate-950/60 md:text-slate-200"
                  }`}
                >
                  {platform.label}
                </span>
              );
            })}
          </div>

          {url.trim() && detectedPlatform !== "unknown" && (
            <span className="font-medium text-emerald-600 dark:text-emerald-400">
              Terdeteksi: {platformMeta.label}
            </span>
          )}
        </div>
      </form>
    </div>
  );
}
