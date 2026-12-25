"use client";

import { Coffee } from "lucide-react";
import { getDonationUrl } from "@/config/monetization";

interface DonationButtonProps {
  /** Override URL opsional (mis. untuk unit test). Default membaca NEXT_PUBLIC_DONATION_URL. */
  href?: string;
  /** Variasi tampilan: pill elegan untuk desktop floating atau link ringkas untuk footer mobile. */
  variant?: "pill" | "inline";
  className?: string;
}

export function DonationButton({
  href,
  variant = "pill",
  className = "",
}: DonationButtonProps) {
  const validUrl =
    href !== undefined ? getDonationUrl(href) : getDonationUrl();

  if (!validUrl) return null;

  if (variant === "inline") {
    return (
      <a
        href={validUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={`inline-flex items-center gap-1.5 font-medium text-amber-300 underline-offset-4 transition hover:text-amber-200 hover:underline ${className}`}
      >
        <Coffee className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Dukung Server</span>
      </a>
    );
  }

  return (
    <a
      href={validUrl}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center gap-2 rounded-full border border-amber-400/70 bg-slate-950/65 px-4 py-2.5 text-sm font-semibold text-amber-300 shadow-lg shadow-black/35 backdrop-blur-md transition hover:-translate-y-0.5 hover:bg-amber-500 hover:text-slate-950 active:scale-95 ${className}`}
    >
      <Coffee className="h-4 w-4" aria-hidden="true" />
      <span>Dukung Server</span>
    </a>
  );
}

