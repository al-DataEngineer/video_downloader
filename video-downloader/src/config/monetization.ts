export type AdPlacement = "below-result" | "above-footer";
export type AdMode = "affiliate" | "network";

export interface AffiliateBannerConfig {
  title: string;
  description: string;
  ctaLabel: string;
  href: string;
  badgeText?: string;
}

export interface NetworkSlotConfig {
  /**
   * URL HTTPS resmi dari iframe jaringan iklan (mis. A-Ads atau Adsterra Native Banner).
   * Pastikan domainnya sudah didaftarkan ke AD_FRAME_DOMAINS di next.config.ts.
   */
  iframeSrc: string;
  /** Label aksesibilitas untuk iframe. */
  title: string;
  /** Tinggi minimum kontainer agar tidak terjadi layout shift (CLS). */
  minHeightPx?: number;
}

export interface ResolvedAffiliateSlot {
  mode: "affiliate";
  banner: AffiliateBannerConfig;
}

export interface ResolvedNetworkSlot {
  mode: "network";
  slot: NetworkSlotConfig;
}

export type ResolvedAdSlot = ResolvedAffiliateSlot | ResolvedNetworkSlot;

/**
 * Validasi ketat URL untuk donasi, affiliate, dan iframe iklan.
 * Hanya mengizinkan protokol `https:` tanpa embedded credentials (`user:pass@host`).
 */
export function isValidHttpsUrl(raw?: string | null): raw is string {
  if (!raw || typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;
    if (!parsed.hostname) return false;
    if (parsed.username || parsed.password) return false;
    return true;
  } catch {
    return false;
  }
}

export function getDonationUrl(
  raw: string | undefined = process.env.NEXT_PUBLIC_DONATION_URL
): string | null {
  if (!isValidHttpsUrl(raw)) return null;
  return raw.trim();
}

export function isAdsEnabled(
  raw: string | undefined = process.env.NEXT_PUBLIC_ADS_ENABLED
): boolean {
  return raw?.trim().toLowerCase() === "true";
}

export function getAdMode(
  raw: string | undefined = process.env.NEXT_PUBLIC_AD_MODE
): AdMode {
  return raw?.trim().toLowerCase() === "network" ? "network" : "affiliate";
}

/**
 * Konfigurasi promo/affiliate mandiri default per posisi.
 * Dapat diisi langsung di sini atau lewat env var NEXT_PUBLIC_AFFILIATE_*.
 */
const DEFAULT_AFFILIATE_BANNERS: Record<AdPlacement, AffiliateBannerConfig> = {
  "below-result": {
    title: process.env.NEXT_PUBLIC_AFFILIATE_TITLE?.trim() || "Rekomendasi Tools Hemat",
    description:
      process.env.NEXT_PUBLIC_AFFILIATE_DESCRIPTION?.trim() ||
      "Cek penawaran pilihan untuk menunjang editing dan penyimpanan videomu.",
    ctaLabel: process.env.NEXT_PUBLIC_AFFILIATE_CTA?.trim() || "Lihat Promo",
    href: process.env.NEXT_PUBLIC_AFFILIATE_URL?.trim() || "",
    badgeText: "Sponsor",
  },
  "above-footer": {
    title: process.env.NEXT_PUBLIC_AFFILIATE_TITLE?.trim() || "Rekomendasi Tools Hemat",
    description:
      process.env.NEXT_PUBLIC_AFFILIATE_DESCRIPTION?.trim() ||
      "Dukung biaya server dengan mencoba layanan pilihan kami.",
    ctaLabel: process.env.NEXT_PUBLIC_AFFILIATE_CTA?.trim() || "Selengkapnya",
    href: process.env.NEXT_PUBLIC_AFFILIATE_URL?.trim() || "",
    badgeText: "Sponsor",
  },
};

/**
 * Konfigurasi slot jaringan iklan (Adsterra Native Banner / A-Ads).
 * Isi `iframeSrc` dengan URL `https://` resmi lalu tambahkan domainnya ke `AD_FRAME_DOMAINS` di `next.config.ts`.
 */
const DEFAULT_NETWORK_SLOTS: Record<AdPlacement, NetworkSlotConfig> = {
  "below-result": {
    iframeSrc: process.env.NEXT_PUBLIC_AD_SLOT_PRIMARY_URL?.trim() || "",
    title: "Slot Iklan Sponsor",
    minHeightPx: 90,
  },
  "above-footer": {
    iframeSrc: process.env.NEXT_PUBLIC_AD_SLOT_FOOTER_URL?.trim() || "",
    title: "Slot Iklan Sponsor Bawah",
    minHeightPx: 90,
  },
};

export interface ResolveAdOptions {
  enabled?: boolean;
  mode?: AdMode;
  affiliate?: Partial<AffiliateBannerConfig>;
  network?: Partial<NetworkSlotConfig>;
}

export function resolveAdSlot(
  placement: AdPlacement,
  options?: ResolveAdOptions
): ResolvedAdSlot | null {
  const enabled = options?.enabled ?? isAdsEnabled();
  if (!enabled) return null;

  const mode = options?.mode ?? getAdMode();

  if (mode === "network") {
    const base = DEFAULT_NETWORK_SLOTS[placement];
    const merged: NetworkSlotConfig = {
      ...base,
      ...options?.network,
      iframeSrc: (options?.network?.iframeSrc ?? base.iframeSrc).trim(),
    };
    if (!isValidHttpsUrl(merged.iframeSrc)) return null;
    return { mode: "network", slot: merged };
  }

  const base = DEFAULT_AFFILIATE_BANNERS[placement];
  const merged: AffiliateBannerConfig = {
    ...base,
    ...options?.affiliate,
    href: (options?.affiliate?.href ?? base.href).trim(),
  };
  if (!isValidHttpsUrl(merged.href)) return null;
  if (!merged.title.trim() || !merged.ctaLabel.trim()) return null;

  return { mode: "affiliate", banner: merged };
}

