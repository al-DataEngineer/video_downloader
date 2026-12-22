"use client";

import { DownloadCloud } from "lucide-react";
import type { HealthResponse } from "@/types/media";
import { ThemeToggle } from "@/components/ThemeToggle";

interface HeaderProps {
  health?: HealthResponse | null;
  healthLoading?: boolean;
}

export function Header(_props: HeaderProps) {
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
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
