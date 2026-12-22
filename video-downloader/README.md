# Video Downloader (100% Vercel Serverless · Zero Database)

Aplikasi web **Video Downloader** berstandar produksi yang berjalan **100% di Vercel** menggunakan **Next.js (App Router) + TypeScript + Tailwind CSS + RapidAPI** tanpa Docker, `yt-dlp`, `ffmpeg`, atau database eksternal.

## Fitur Utama

- **100% Vercel Native:** Frontend dan API Routes menyatu dalam satu proyek Next.js App Router (`sin1` / Singapore region default).
- **Security & Quota Shield:**
  - Anti-SSRF URL Validator + allowlist domain (`tiktok.com`, `instagram.com`, `facebook.com`, `fb.watch`, `x.com`, `twitter.com`, `youtube.com`, `youtu.be`).
  - Sanitasi parameter tracking (`utm_*`, `fbclid`, `igshid`, `si`, dll.).
  - Proxy-aware sliding-window rate limiter + global hourly budget guard.
  - Honeypot anti-bot field & Origin/Host CSRF guard.
  - Privacy-first structured JSON logger (otomatis menyensor API key, IP, dan path URL sensitif).
- **Resilient Provider Engine:**
  - Adapter RapidAPI fleksibel (mendukung `GET` dan `POST` + parser multi-schema: TikWM, Social Download All in One, `medias`, `formats`, `links`).
  - Fallback provider opsional + circuit breaker.
  - Built-in `MockMediaProvider` agar lokal dev, demo, dan CI berjalan tanpa memakan kuota RapidAPI.
  - In-memory LRU TTL Cache + Request Coalescing (anti-double-hit saat klik ganda atau request bersamaan).
- **UI/UX Produksi:**
  - Auto-detect platform dari input URL, tombol Tempel/Hapus, dan loading skeleton.
  - Tab **Video** & **Audio** dengan anti-403 direct download (`no-referrer`) + tombol manual fallback (**Buka** & **Salin Link**).
  - **Auto-Clear Engine:** hasil dan kolom input otomatis dibersihkan beberapa detik setelah unduhan dimulai.
  - Dark/Light mode (anti-flicker), Live Health Badge, Toast notification, serta Modal Ketentuan Penggunaan & DMCA.

## Struktur Proyek

```text
src/
├── app/
│   ├── api/v1/health/route.ts   # Status server, mode live/mock, cache stats
│   ├── api/v1/extract/route.ts  # Ekstraksi metadata & direct download links
│   ├── layout.tsx               # SEO metadata, font Inter, anti-flicker theme script
│   ├── page.tsx                 # Single-page app + auto-clear engine
│   └── globals.css
├── components/                  # Komponen UI modular
├── lib/
│   ├── env.ts                   # Validasi environment dengan Zod
│   ├── logger.ts                # Privacy-first structured JSON logger
│   ├── errors.ts                # Unified ErrorCode & pesan Bahasa Indonesia
│   ├── security/                # Anti-SSRF, rate limit, origin guard
│   ├── cache/                   # LRU TTL cache + request coalescing
│   ├── providers/               # RapidAPI generic adapter, mock, registry
│   └── client/                  # API client (sessionStorage cache), platform, formatters
└── types/media.ts               # Shared TypeScript & Zod schemas
tests/                           # Unit & integration tests (Vitest)
```

## Menjalankan di Lokal

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Salin file environment:**
   ```bash
   cp .env.example .env.local
   ```
   Secara default `USE_MOCK_PROVIDER=true`, jadi kamu bisa langsung mengetes seluruh alur tanpa API key.
3. **Jalankan server development:**
   ```bash
   npm run dev
   ```
   Buka `http://localhost:3000`.

## Pengujian & Verifikasi

```bash
npm test              # Menjalankan seluruh test Vitest
npm run typecheck     # tsc --noEmit
npm run build         # Production Next.js build
```

## Deploy ke Vercel

1. Push repositori ini ke GitHub.
2. Buka [Vercel](https://vercel.com/new), import repo tersebut.
3. Di menu **Project Settings → Environment Variables**, tambahkan:
   - `USE_MOCK_PROVIDER=false`
   - `RAPIDAPI_KEY=<kunci_rapidapi_kamu>`
   - `RAPIDAPI_HOST=<host_rapidapi_kamu>`
   - `RAPIDAPI_ENDPOINT_URL=<endpoint_lengkap_rapidapi_kamu>`
   - `RAPIDAPI_METHOD=POST` (atau `GET` sesuai API pilihanmu)
   - `RAPIDAPI_URL_PARAM=url`
4. Klik **Deploy**. Jangan pernah menambahkan prefix `NEXT_PUBLIC_` pada variabel `RAPIDAPI_*`.

## Endpoint API

### `GET /api/v1/health`
Mengembalikan status layanan, mode aktif (`live`/`mock`), konfigurasi provider (tanpa membocorkan secret), batas rate limit, dan statistik cache.

### `POST /api/v1/extract`
Body JSON:
```json
{
  "url": "https://www.tiktok.com/@user/video/1234567890",
  "website": ""
}
```
Mengembalikan metadata video dan daftar format `video`/`audio` yang sudah dinormalisasi, lengkap dengan header `X-Request-Id`, `X-Cache-Status`, dan `X-RateLimit-*`.
