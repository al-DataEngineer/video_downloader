"use client";

import { DownloadCloud } from "lucide-react";
import type { HealthResponse } from "@/types/media";
import { ThemeToggle } from "@/components/ThemeToggle";

interface HeaderProps {
  health: HealthResponse | null;
  healthLoading: boolean;
}

export function Header({ health, healthLoading }: HeaderProps) {
  const badgeConfig = healthLoading
    ? {
        dot: "bg-slate-400 animate-pulse",
        text: "Memeriksa...",
        cls: "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400",
      }
    : !health
      ? {
          dot: "bg-rose-500",
          text: "Offline",
          cls: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300",
        }
      : health.mode === "live"
        ? {
            dot: "bg-emerald-500 animate-pulse",
            text: "Live API",
            cls: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300",
          }
        : {
            dot: "bg-amber-500",
            text: "Mode Demo",
            cls: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300",
          };

  return (
    <header className="sticky top-0 z-30 border-b-2 border-green-400 bg-white/95 backdrop-blur-md dark:border-green-500/80 dark:bg-slate-950/90">
      <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-green-500 text-white shadow-sm shadow-green-500/25">
            <DownloadCloud className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <p className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
              Video Downloader
            </p>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Cepat · Tanpa Simpan Data
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${badgeConfig.cls}`}
            title={
              health
                ? `Mode: ${health.mode} | Limit: ${health.limits.requestsPerMinute}/menit | Cache TTL: ${health.limits.cacheTtlSeconds}d`
                : "Status server"
            }
          >
            <span className={`h-2 w-2 rounded-full ${badgeConfig.dot}`} />
            {badgeConfig.text}
          </span>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
