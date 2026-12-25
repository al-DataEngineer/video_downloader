import type { NextConfig } from "next";

/**
 * Daftar domain jaringan iklan yang diizinkan untuk CSP (tanpa wildcard `*`).
 * Saat mengaktifkan iklan (`NEXT_PUBLIC_ADS_ENABLED=true`), tambahkan HANYA
 * domain resmi yang dipakai oleh slot iklan Anda lalu redeploy.
 *
 * Contoh Adsterra (ganti dengan domain resmi dari dashboard akun Anda):
 *   "https://www.highperformanceformat.com"
 *   "https://pl12345678.highperformanceformat.com"
 *
 * Contoh A-Ads:
 *   "https://ad.a-ads.com"
 *   "https://acceptable.a-ads.com"
 */
const AD_SCRIPT_DOMAINS: string[] = [
  // Contoh: "https://www.highperformanceformat.com",
];

const AD_FRAME_DOMAINS: string[] = [
  // Contoh: "https://ad.a-ads.com",
  // Contoh: "https://www.highperformanceformat.com",
];

const AD_CONNECT_DOMAINS: string[] = [
  // Tambahkan domain endpoint tracking/beacon jika diwajibkan oleh jaringan iklan.
];

const securityHeaders = [
  {
    key: "X-DNS-Prefetch-Control",
    value: "on",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    key: "X-Frame-Options",
    value: "DENY",
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), interest-cohort=()",
  },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      ["script-src 'self' 'unsafe-inline' 'unsafe-eval'", ...AD_SCRIPT_DOMAINS].join(" "),
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' https: data: blob:",
      "media-src 'self' https: blob:",
      "font-src 'self' https://fonts.gstatic.com data:",
      ["connect-src 'self' https:", ...AD_CONNECT_DOMAINS].join(" "),
      ["frame-src 'self'", ...AD_FRAME_DOMAINS].join(" "),
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: "https", hostname: "**.tiktokcdn.com" },
      { protocol: "https", hostname: "**.tiktokcdn-us.com" },
      { protocol: "https", hostname: "**.cdninstagram.com" },
      { protocol: "https", hostname: "**.fbcdn.net" },
      { protocol: "https", hostname: "pbs.twimg.com" },
      { protocol: "https", hostname: "i.ytimg.com" },
      { protocol: "https", hostname: "placehold.co" },
    ],
  },
  webpack(config) {
    config.resolve.symlinks = false;
    return config;
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
