"use client";

import Link from "next/link";
import { DownloadCloud } from "lucide-react";
import type { HealthResponse } from "@/types/media";
import { ThemeToggle } from "@/components/ThemeToggle";

interface HeaderProps {
  health?: HealthResponse | null;
  healthLoading?: boolean;
}

export function Header(_props: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b-2 border-green-400 bg-white/95 backdrop-blur-md dark:border-green-500/80 dark:bg-slate-950/90 md:border-green-400/45 md:bg-slate-950/55">
      <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-green-500 text-white shadow-sm shadow-green-500/25">
            <DownloadCloud className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <p className="text-sm font-bold tracking-tight text-slate-900 dark:text-white md:text-white">
              Video Downloader
            </p>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 md:text-slate-300">
              Cepat · Tanpa Simpan Data
            </p>
          </div>
        </Link>

        <div className="flex items-center gap-3">
          <Link
            href="/download"
            className="rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-green-50 hover:text-green-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-green-300 md:text-slate-100 md:hover:bg-green-500/20 md:hover:text-green-300"
          >
            Download
          </Link>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
