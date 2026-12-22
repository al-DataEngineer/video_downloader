import type { PlatformId } from "@/types/media";

export interface PlatformMeta {
  id: PlatformId;
  label: string;
  badgeClass: string;
  shortCode: string;
}

export const PLATFORM_META: Record<PlatformId, PlatformMeta> = {
  tiktok: {
    id: "tiktok",
    label: "TikTok",
    badgeClass:
      "bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-slate-700/40",
    shortCode: "TT",
  },
  instagram: {
    id: "instagram",
    label: "Instagram",
    badgeClass:
      "bg-gradient-to-r from-fuchsia-600 to-amber-500 text-white border-transparent",
    shortCode: "IG",
  },
  facebook: {
    id: "facebook",
    label: "Facebook",
    badgeClass: "bg-blue-600 text-white border-blue-500/40",
    shortCode: "FB",
  },
  x: {
    id: "x",
    label: "X / Twitter",
    badgeClass:
      "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-900 border-zinc-700/40",
    shortCode: "X",
  },
  youtube: {
    id: "youtube",
    label: "YouTube",
    badgeClass: "bg-red-600 text-white border-red-500/40",
    shortCode: "YT",
  },
  unknown: {
    id: "unknown",
    label: "Tautan",
    badgeClass:
      "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-300 dark:border-slate-700",
    shortCode: "?",
  },
};

export const SUPPORTED_PLATFORMS: readonly PlatformMeta[] = [
  PLATFORM_META.tiktok,
  PLATFORM_META.instagram,
  PLATFORM_META.facebook,
  PLATFORM_META.x,
  PLATFORM_META.youtube,
];

const HOST_PATTERNS: ReadonlyArray<{ id: Exclude<PlatformId, "unknown">; match: RegExp }> = [
  { id: "tiktok", match: /(^|\.)tiktok\.com$/i },
  { id: "instagram", match: /(^|\.)(instagram\.com|instagr\.am)$/i },
  { id: "facebook", match: /(^|\.)(facebook\.com|fb\.watch|fb\.com)$/i },
  { id: "x", match: /(^|\.)(x\.com|twitter\.com)$/i },
  { id: "youtube", match: /(^|\.)(youtube\.com|youtu\.be)$/i },
];

export function detectPlatformClient(rawUrl: string): PlatformId {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "unknown";
  try {
    const withProtocol = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    const host = new URL(withProtocol).hostname.toLowerCase();
    for (const entry of HOST_PATTERNS) {
      if (entry.match.test(host)) return entry.id;
    }
    return "unknown";
  } catch {
    return "unknown";
  }
}
