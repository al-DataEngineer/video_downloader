# Security Audit & Hardening Report — `video-downloader`

**Tanggal Audit:** 25 Desember 2026  
**Scope:** Seluruh codebase Next.js (`video-downloader/src/**`), konfigurasi (`next.config.ts`, `vercel.json`), dependency supply chain (`npm audit`), dan riwayat file Git.  
**Pendekatan:** Zero-Trust Red Team + Blue Team (tanpa merusak fungsi utama maupun kontrak Google Apps Script).

---

## Ringkasan Temuan & Status Perbaikan

| ID | Severity | Temuan | Lokasi | Status |
| --- | --- | --- | --- | --- |
| SEC-01 | **HIGH** | Upstream `fetch` pada `media-proxy` memakai `redirect: "follow"` (celah SSRF bypass via HTTP 302 ke IP internal/metadata), mengizinkan `http:`, dan tidak memiliki `AbortController` timeout. | `src/app/api/v1/media-proxy/route.ts` | **FIXED** |
| SEC-02 | **HIGH** | Endpoint JSON publik & internal tidak membatasi ukuran body request (rentan payload flooding / DoS) dan skema Zod tidak memakai `.strict()` (rentan *mass assignment*). | `src/app/api/v1/extract/route.ts`, `feedback/route.ts`, `internal/*/route.ts`, `src/types/media.ts`, `src/lib/db/schemas.ts` | **FIXED** |
| SEC-03 | **HIGH** | Dependency CVE: `postcss <=8.5.22` (via `next@15.3.0`) dan `zod <4.6.6` (DoS memori koleksi besar). Upgrade ke `next@16` / `zod@4` bersifat *breaking change*; dimitigasi dengan batas payload `8 KB` + `max(200)` array ID. | `package.json` | **MITIGATED** |
| SEC-04 | **MEDIUM** | Potensi **CSV / Google Sheets Formula Injection (CWE-1236)** pada field teks bebas (`title`, `name`, `message`) yang diekspor ke Google Sheets. | `src/lib/db/neon.ts` | **FIXED** |
| SEC-05 | **MEDIUM** | Endpoint internal `/api/v1/internal/*` belum memiliki rate limiting terhadap brute-force token; `requireSyncAuth` belum memeriksa panjang minimum `SYNC_API_KEY`. | `src/lib/security/sync-auth.ts` | **FIXED** |
| SEC-06 | **MEDIUM** | `feedback/route.ts` memakai `Map` ad-hoc tanpa batas maksimum entri (`maxTrackedKeys`) sehingga berpotensi tumbuh tidak terkendali saat serangan spam dari banyak IP. | `src/app/api/v1/feedback/route.ts` | **FIXED** |
| SEC-07 | **LOW** | Batas array `ids` pada `AckLogsSchema` terlalu longgar (`max(1000)` → diperketat ke `max(200)`). | `src/lib/db/schemas.ts` | **FIXED** |
| SEC-08 | **LOW** | Header `Permissions-Policy` belum mematikan `payment=()` dan `Referrer-Policy` diselaraskan ke `strict-origin-when-cross-origin`. | `next.config.ts` | **FIXED** |
| SEC-09 | **INFO** | `npm audit` melaporkan kerentanan pada `vitest` / `@vitest/mocker` / `tinypool` (devDependency saja, tidak ikut ke bundle produksi Vercel). | `package.json` (`devDependencies`) | **DOCUMENTED** |
| SEC-10 | **INFO** | Audit secret Git: `git ls-files` memastikan **hanya `.env.example`** yang ter-track. Tidak ada `.env`, `DATABASE_URL`, `RAPIDAPI_KEY`, atau `SYNC_API_KEY` yang bocor ke repository maupun client bundle. | Repository Git | **PASS** |

---

## Rincian Mitigasi

- **Anti-SSRF & Proxy Hardening (SEC-01):** `media-proxy` kini mewajibkan `https:`, memakai `redirect: "error"`, memasang `AbortController` timeout 15 detik, serta mengembalikan `Cache-Control: no-store` & `X-Content-Type-Options: nosniff`.
- **Body Limit & Strict Zod (SEC-02, SEC-07):** Helper `readJsonWithSizeLimit(request, 8192)` menolak payload >8 KB dengan `HTTP 413`, seluruh skema input memakai `.strict()`, dan batas array `ids` diperketat menjadi `200`.
- **Anti Formula Injection (SEC-04):** Helper `sanitizeForSpreadsheet()` menambahkan prefix aman `'` pada nilai teks bebas yang diawali `=`, `+`, `-`, `@`, `\t`, atau `\r` sebelum disimpan ke PostgreSQL/Google Sheets (tanpa mengubah URL `https://...` yang sah).
- **Auth & Brute-Force Shield (SEC-05, SEC-06):** `requireSyncAuth` menerapkan *fail-closed* jika `SYNC_API_KEY` kosong atau `< 16` karakter, memakai SHA-256 + `crypto.timingSafeEqual`, dan memasang `SlidingWindowRateLimiter` khusus (`30/menit`, `1000/jam`) + limiter terpisah untuk `POST /api/v1/feedback` (`5/menit`, `120/jam`).
- **Header Security (SEC-08):** `next.config.ts` mengirim `CSP`, `HSTS`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (termasuk `payment=()`), dan `poweredByHeader: false`.

---

## Rekomendasi Manual di Dashboard (Vercel / Neon / RapidAPI)
1. **Vercel Firewall / Rate Limiting:** Aktifkan aturan *rate limit* ringan di edge Vercel untuk `/api/v1/extract` dan `/api/v1/feedback`.
2. **Rotasi Secret Berkala:** Pastikan `SYNC_API_KEY` minimal 32 karakter acak (mis. `openssl rand -hex 32`).
3. **RapidAPI Budget Alert:** Aktifkan notifikasi kuota bulanan dan *hard limit* (nonaktifkan auto-overage) di dashboard RapidAPI.
4. **Neon PostgreSQL:** Pastikan koneksi selalu memakai `sslmode=require` dan batasi akses role database sesuai kebutuhan minimal.

