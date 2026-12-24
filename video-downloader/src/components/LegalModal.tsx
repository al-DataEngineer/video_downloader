"use client";

import { useEffect } from "react";
import { ShieldAlert, X } from "lucide-react";

interface LegalModalProps {
  open: boolean;
  onClose: () => void;
}

const LEGAL_SECTIONS = [
  {
    title: "1. Sifat & Ruang Lingkup Layanan",
    body: "Video Downloader merupakan alat bantu teknis berbasis web yang memfasilitasi akses unduhan terhadap tautan media yang bersifat publik. Layanan ini bersifat independen dan tidak berafiliasi dengan, disponsori oleh, atau didukung secara resmi oleh TikTok, Instagram, Facebook/Meta, X/Twitter, maupun YouTube/Google. Seluruh merek dagang dan logo merupakan milik pemegang hak masing-masing.",
  },
  {
    title: "2. Tanpa Penyimpanan Media & Data (Zero-Persistence)",
    body: "Kami tidak meng-host, menyimpan, mengarsipkan, atau mengindeks file video maupun audio di server atau database kami. Proses ekstraksi hanya meneruskan tautan sementara langsung dari penyedia sumber ke perangkat pengguna. Untuk fitur konversi Audio (MP3) dari platform tanpa tautan audio terpisah, pemrosesan dilakukan sepenuhnya di memori browser pengguna menggunakan token proxy bertanda tangan kriptografi (berlaku 10 menit, batas maksimal 40 MB) tanpa menyimpan file di server. Kolom input dan hasil otomatis dibersihkan di sisi klien setelah unduhan dimulai.",
  },
  {
    title: "3. Penggunaan yang Diizinkan & Larangan",
    body: "Dengan menggunakan layanan ini, Anda menyatakan dan menyetujui bahwa Anda hanya akan mengunduh konten milik Anda sendiri, konten berlisensi bebas (seperti Creative Commons/Domain Publik), atau konten yang telah memperoleh izin tertulis dari pemilik hak cipta. Dilarang keras menggunakan layanan ini untuk mengakses konten privat, melewati pembatasan akses (DRM/paywall), melakukan pengambilan data massal otomatis (scraping/bot), melanggar ketentuan layanan platform sumber, atau mendistribusikan ulang konten secara komersial tanpa izin.",
  },
  {
    title: "4. Hak Kekayaan Intelektual & Tanggung Jawab Pengguna",
    body: "Seluruh hak cipta, hak distribusi, dan hak kekayaan intelektual atas konten yang diakses melalui layanan ini tetap sepenuhnya berada pada kreator atau pemegang hak yang sah. Pengunduhan file tidak memberikan hak kepemilikan ataupun lisensi distribusi ulang. Anda bertanggung jawab penuh secara hukum atas penggunaan, penyimpanan, dan penyebaran setiap file yang Anda unduh melalui perangkat Anda.",
  },
  {
    title: "5. Privasi, Keamanan & Pembatasan Kuota",
    body: "Layanan ini menerapkan perlindungan keamanan teknis termasuk validasi domain, pencegahan SSRF, penyensoran parameter pelacakan URL, pembatasan laju permintaan (rate limit), serta kuota penggunaan wajar untuk menjaga stabilitas sistem. Kami tidak menggunakan cookie pelacakan iklan dan tidak menyimpan riwayat tautan pribadi pengguna. Log teknis sistem yang bersifat sementara hanya mencatat status operasional secara anonim (tanpa alamat IP utuh maupun tautan lengkap).",
  },
  {
    title: "6. Batasan Tanggung Jawab & Ketersediaan Layanan",
    body: "Layanan disediakan “sebagaimana adanya” (as is) dan “sebagaimana tersedia” (as available) tanpa jaminan eksplisit maupun tersirat terkait ketersediaan tanpa gangguan, keakuratan metadata, kualitas media, atau dukungan permanen terhadap platform pihak ketiga tertentu. Pengelola tidak bertanggung jawab atas kerugian langsung maupun tidak langsung yang timbul akibat penggunaan, keterlambatan, kegagalan unduhan, atau penyalahgunaan layanan oleh pengguna.",
  },
  {
    title: "7. Pemberitahuan & Prosedur DMCA",
    body: "Kami menghormati hak kekayaan intelektual seluruh kreator dan penerbit. Karena layanan ini tidak menyimpan atau meng-host file media apa pun di servernya, permintaan penghapusan konten permanen harus diajukan langsung kepada platform sumber tempat media tersebut dihosting (misalnya TikTok, Instagram, Facebook, X, atau YouTube). Apabila Anda adalah pemilik hak cipta yang ingin melaporkan dugaan penyalahgunaan layanan atau meminta pemblokiran domain/tautan tertentu pada sistem kami, harap sertakan bukti kepemilikan hak cipta yang sah beserta URL spesifik yang dimaksud saat menghubungi pengelola situs.",
  },
  {
    title: "8. Perubahan Ketentuan",
    body: "Pengelola berhak memperbarui atau menyesuaikan Syarat & Ketentuan ini sewaktu-waktu tanpa pemberitahuan sebelumnya sesuai perubahan teknis, kebijakan platform sumber, maupun ketentuan hukum yang berlaku. Penggunaan berkelanjutan atas layanan ini dianggap sebagai persetujuan Anda terhadap versi ketentuan terbaru.",
  },
] as const;

export function LegalModal({ open, onClose }: LegalModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm animate-fade-in sm:p-6"
      onClick={onClose}
    >
      <div
        className="flex max-h-[76dvh] w-full max-w-[92vw] flex-col overflow-hidden rounded-3xl border border-green-400/55 bg-slate-950/80 shadow-2xl shadow-black/50 backdrop-blur-xl sm:max-h-[82dvh] sm:max-w-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-green-400/35 px-4 py-3.5 sm:gap-4 sm:px-6 sm:py-5">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300 sm:h-10 sm:w-10">
              <ShieldAlert className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div>
              <h2
                id="legal-modal-title"
                className="text-sm font-bold text-white sm:text-lg"
              >
                Syarat, Ketentuan &amp; Kebijakan DMCA
              </h2>
              <p className="text-[11px] text-slate-300/85 sm:text-xs">
                Terakhir diperbarui: Desember 2026 · Penggunaan wajar &amp; privasi
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="rounded-xl p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4 sm:h-5 sm:w-5" />
          </button>
        </div>

        <div className="space-y-3.5 overflow-y-auto px-4 py-4 text-xs leading-relaxed text-slate-200/90 sm:space-y-4 sm:px-6 sm:py-5 sm:text-sm">
          <p className="rounded-2xl border border-green-400/30 bg-slate-900/60 p-3 text-[11px] leading-relaxed text-slate-300 sm:p-3.5 sm:text-xs">
            Harap baca ketentuan berikut dengan saksama sebelum menggunakan layanan ini.
            Dengan memasukkan tautan atau mengunduh media melalui situs ini, Anda dianggap
            telah membaca, memahami, dan menyetujui seluruh ketentuan di bawah ini.
          </p>

          {LEGAL_SECTIONS.map((section) => (
            <div key={section.title} className="space-y-1">
              <h3 className="text-xs font-semibold text-green-300 sm:text-sm">
                {section.title}
              </h3>
              <p className="text-[11.5px] leading-relaxed text-slate-200/90 sm:text-[13px]">
                {section.body}
              </p>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-green-400/35 px-4 py-3 sm:px-6 sm:py-4">
          <p className="text-[10.5px] text-slate-300/75 sm:text-[11px]">
            Berlaku untuk seluruh fitur unduhan video &amp; audio.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 shrink-0 items-center justify-center rounded-xl border border-green-400/70 bg-green-500 px-4 text-xs font-semibold text-white shadow-sm shadow-green-500/25 transition hover:bg-green-600 active:scale-[0.98] sm:h-10 sm:px-5"
          >
            Saya Mengerti
          </button>
        </div>
      </div>
    </div>
  );
}
