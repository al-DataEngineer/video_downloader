<div align="center">

# 🎬 Video Downloader

**Unduh Video & Audio MP3 dalam Sekali Klik — Cepat, Bersih, Tanpa Simpan Data.**

Aplikasi web modern **100% Vercel Serverless** berbasis **Next.js 15 (App Router)**, **TypeScript**, dan **Tailwind CSS** dengan tema **putih bersih & aksen hijau terang** (`#22c55e`). Mendukung **TikTok, Instagram, Facebook, X/Twitter, dan YouTube** lengkap dengan ekstraksi **Audio Only (MP3)** tanpa FFmpeg di server dan tanpa database eksternal.

[![Live Demo](https://img.shields.io/badge/LIVE_DEMO-video--downloader-22c55e?style=for-the-badge&logo=vercel&logoColor=white)](https://video-downloader-kappa-nine.vercel.app)
[![Next.js](https://img.shields.io/badge/Next.js-15.5-22c55e?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-16a34a?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-v4-4ade80?style=for-the-badge&logo=tailwindcss&logoColor=052e16)](https://tailwindcss.com/)
[![Tests](https://img.shields.io/badge/Vitest-31%2F31_Passing-22c55e?style=for-the-badge&logo=vitest&logoColor=white)](#-pengujian--verifikasi)

[Buka Aplikasi Live](https://video-downloader-kappa-nine.vercel.app) · [Arsitektur](#-arsitektur-sistem) · [Dukungan Platform](#-dukungan-platform) · [Deploy ke Vercel](#-deploy-ke-vercel)

</div>

---

## ✨ Fitur Utama

| Kategori | Deskripsi |
| --- | --- |
| **Video HD & Tanpa Watermark** | Deteksi otomatis platform dari URL, menampilkan metadata bersih, thumbnail, durasi, serta pilihan kualitas video terbaik (termasuk badge *Dengan Audio* & *No WM*). |
| **Audio Only (MP3) — 5 Platform** | **TikTok** (`music_url` native), **YouTube** (mode `mp3` *on-demand* agar hemat kuota), serta **Instagram, Facebook, & X** lewat ekstraksi **MP3 langsung di browser** (`@breezystack/lamejs` + fallback WAV). |
| **Zero-Persistence & Auto-Clear** | Tidak menyimpan file video/audio maupun riwayat tautan di database. Form & hasil dibersihkan otomatis setelah unduhan dimulai. |
| **Security & Quota Shield** | Anti-SSRF URL validator + domain allowlist, sanitasi parameter tracking, sliding-window rate limit, hourly budget guard, honeypot anti-bot, dan Origin Guard. |
| **Signed Streaming Proxy** | Endpoint `/api/v1/media-proxy` dengan token **HMAC-SHA256** (masa berlaku 10 menit), batas aman **40 MB** (`HTTP 413`), `referrerPolicy: no-referrer`, dan streaming langsung tanpa buffering di memori server. |
| **Cepat & Hemat Kuota** | **In-memory LRU TTL Cache** + **Request Coalescing** (anti double-hit saat klik ganda), ditambah `sessionStorage` cache di sisi klien. |
| **UI Modern Putih & Hijau Terang** | Default tema putih bersih dengan garis tepi hijau terang (`green-400`/`green-500`), dukungan toggle mode gelap, *loading skeleton*, notifikasi toast, serta modal **Syarat, Ketentuan & Kebijakan DMCA** 8 pasal. |

---

## 🌐 Dukungan Platform

| Platform | Video HD | Audio Only (MP3) | Metode Audio |
| --- | :---: | :---: | --- |
| **TikTok** | ✅ | ✅ | Native API (`music_url` / `audio_url`) |
| **YouTube** | ✅ | ✅ | On-demand API (`POST /youtube/download`, `format: "mp3"`) |
| **Instagram** | ✅ | ✅ | Signed Streaming Proxy → Client-side MP3 Extractor |
| **Facebook** | ✅ | ✅ | Signed Streaming Proxy → Client-side MP3 Extractor |
| **X / Twitter** | ✅ | ✅ | Signed Streaming Proxy → Client-side MP3 Extractor |

---

## 🏗 Arsitektur Sistem

```mermaid
flowchart LR
    U["Browser User<br/>(Next.js UI + MP3 Extractor)"] -->|POST /api/v1/extract| E["API Route /extract"]
    E --> S["Security Shield<br/>Origin · Honeypot · Rate Limit · Anti-SSRF"]
    S --> C["LRU TTL Cache<br/>+ Request Coalescing"]
    C -->|Miss| P["Provider Registry<br/>Circuit Breaker + Failover"]
    P --> R["RapidAPI<br/>(/fetch & /youtube/download)"]
    E -->|video + audioProxyToken| U
    U -->|GET /api/v1/media-proxy?token=...| M["Signed Streaming Proxy<br/>HMAC-SHA256 · Max 40 MB"]
    M -->|ReadableStream| U
```

---

## 📁 Struktur Proyek

```text
video-downloader/
├── src/
│   ├── app/
│   │   ├── api/v1/
│   │   │   ├── health/route.ts         # Status layanan, mode live/mock, statistik cache
│   │   │   ├── extract/route.ts        # Ekstraksi metadata, direct link & audioProxyToken
│   │   │   └── media-proxy/route.ts    # Signed streaming proxy (HMAC-SHA256, max 40 MB)
│   │   ├── layout.tsx                  # Metadata SEO, font Inter, default light theme script
│   │   ├── page.tsx                    # Single-page app, auto-clear engine, kartu fitur
│   │   └── globals.css                 # Tailwind v4 tokens & animasi
│   ├── components/
│   │   ├── Header.tsx                  # Brand Video Downloader & ThemeToggle
│   │   ├── UrlForm.tsx                 # Input URL, auto-detect platform, Tempel/Hapus, honeypot
│   │   ├── ResultSkeleton.tsx          # Animasi loading skeleton
│   │   ├── VideoCard.tsx               # Thumbnail, metadata, simpan thumbnail
│   │   ├── FormatTabs.tsx              # Tab Video & Audio (native MP3 / YouTube / ekstraksi lokal)
│   │   ├── ErrorBanner.tsx             # Pesan error ramah + tombol Coba Lagi
│   │   ├── LegalModal.tsx              # Syarat, Ketentuan & Kebijakan DMCA (8 pasal)
│   │   ├── Toast.tsx                   # Notifikasi toast
│   │   └── ThemeToggle.tsx             # Switch tema Putih / Gelap
│   ├── lib/
│   │   ├── env.ts                      # Validasi environment ketat dengan Zod
│   │   ├── logger.ts                   # Privacy-first structured JSON logger
│   │   ├── errors.ts                   # Unified ErrorCode & pesan Bahasa Indonesia
│   │   ├── cache/ttl-cache.ts          # In-memory LRU TTL Cache + Request Coalescing
│   │   ├── security/
│   │   │   ├── url-validator.ts        # Anti-SSRF, allowlist domain, sanitasi tracking params
│   │   │   ├── rate-limit.ts           # Sliding-window rate limit + hourly budget guard
│   │   │   ├── origin-guard.ts         # Validasi Origin/Host & honeypot anti-bot
│   │   │   └── proxy-token.ts          # Sign & verify token HMAC-SHA256 (10 menit)
│   │   ├── providers/
│   │   │   ├── types.ts                # Interface MediaProvider & input types
│   │   │   ├── rapidapi-generic.ts     # Adapter GET/POST + parser multi-schema & routing YT
│   │   │   ├── mock-provider.ts        # Mock provider deterministik untuk dev/testing
│   │   │   └── registry.ts             # Orchestrator Primary → Fallback + Circuit Breaker
│   │   └── client/
│   │       ├── api.ts                  # Typed fetch client + sessionStorage cache
│   │       ├── audio-extractor.ts      # Client-side MP3 encoder (@breezystack/lamejs + WAV fallback)
│   │       ├── platform.ts             # Deteksi platform dari URL
│   │       └── formatters.ts           # Format durasi, ukuran file, sanitasi nama file
│   └── types/media.ts                  # Shared TypeScript & Zod schemas
├── tests/                              # Unit & integration tests (Vitest — 31/31 lulus)
├── .github/workflows/ci.yml            # CI: vitest + tsc --noEmit + next build
├── next.config.ts                      # Security headers (CSP, HSTS, X-Frame-Options, dll.)
├── vercel.json                         # Konfigurasi Vercel Serverless (region sin1)
├── vitest.config.ts
└── .env.example
```

---

## 🚀 Menjalankan di Lokal

```bash
# 1. Masuk ke folder aplikasi
cd video-downloader

# 2. Install dependencies
npm install

# 3. Salin file environment (default: Mode Mock tanpa kuota API)
cp .env.example .env.local

# 4. Jalankan server development
npm run dev
```

Buka **`http://localhost:3000`** di browser.

---

## 🧪 Pengujian & Verifikasi

```bash
npm test            # Menjalankan seluruh 6 suite test Vitest (31/31 passed)
npm run typecheck   # Validasi tipe TypeScript (tsc --noEmit)
npm run build       # Production Next.js build
```

---

## ☁️ Deploy ke Vercel

1. Import repositori ini di [Vercel](https://vercel.com/new) dengan **Root Directory** diarahkan ke `video-downloader`.
2. Atur **Environment Variables** pada *Project Settings → Environment Variables* (**jangan** gunakan prefix `NEXT_PUBLIC_` untuk API key!):

| Variabel | Wajib | Contoh / Keterangan |
| --- | :---: | --- |
| `USE_MOCK_PROVIDER` | Ya | `false` untuk mode live, `true` untuk demo/mock |
| `RAPIDAPI_KEY` | Ya (live) | API key RapidAPI kamu *(simpan sebagai Secret)* |
| `RAPIDAPI_HOST` | Ya (live) | Host endpoint RapidAPI |
| `RAPIDAPI_ENDPOINT_URL` | Ya (live) | URL lengkap endpoint ekstraksi |
| `RAPIDAPI_METHOD` | Opsional | `GET` atau `POST` (default: `GET`) |
| `RAPIDAPI_URL_PARAM` | Opsional | Nama parameter URL (default: `url`) |
| `RATE_LIMIT_MAX_PER_MINUTE` | Opsional | Batas per IP per menit (default: `10`) |
| `RATE_LIMIT_HOURLY_BUDGET` | Opsional | Batas global per jam (mis. `30` untuk hemat kuota) |
| `PROXY_SIGNING_SECRET` | Opsional | Secret HMAC untuk `/api/v1/media-proxy` (otomatis diturunkan dari `RAPIDAPI_KEY` jika kosong) |

3. Klik **Deploy**.

---

## 🔌 Ringkasan Endpoint API

| Method | Endpoint | Fungsi |
| :---: | --- | --- |
| `GET` | `/api/v1/health` | Status server, mode aktif (`live`/`mock`), batas rate limit, dan statistik cache. |
| `POST` | `/api/v1/extract` | Ekstraksi metadata & tautan unduhan. Mendukung `{ "url": "...", "requestedFormat": "1080p" \| "720p" \| "mp3" }`. |
| `GET` | `/api/v1/media-proxy?token=...` | Streaming media terverifikasi HMAC-SHA256 (Origin Guard + Anti-SSRF + batas 40 MB). |

---

## 🛡 Keamanan & Privasi

- Seluruh kredensial `RAPIDAPI_*` hanya dibaca di **Server Route Handler**.
- Header keamanan lengkap di `next.config.ts`: `CSP`, `HSTS`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, dan `Permissions-Policy`.
- Log JSON terstruktur menyensor API key, token, IP (`x.x.x.0/24`), dan path URL pengguna.

---

<div align="center">

<sub>© 2026 Video Downloader - dikembangkan oleh **ALengine -web.app**</sub>

</div>
