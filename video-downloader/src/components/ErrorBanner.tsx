"use client";

import { AlertCircle, RotateCcw } from "lucide-react";

interface ErrorBannerProps {
  message: string;
  code?: string;
  retryable?: boolean;
  onRetry?: () => void;
}

export function ErrorBanner({
  message,
  code,
  retryable,
  onRetry,
}: ErrorBannerProps) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50/90 p-4 text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-100 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
        <div className="space-y-0.5">
          <p className="text-sm font-semibold leading-snug">{message}</p>
          {code && (
            <p className="font-mono text-[11px] uppercase tracking-wide text-rose-600/80 dark:text-rose-300/80">
              Kode: {code}
            </p>
          )}
        </div>
      </div>

      {retryable && onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-white px-3.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200 dark:hover:bg-rose-900"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Coba Lagi
        </button>
      )}
    </div>
  );
}
