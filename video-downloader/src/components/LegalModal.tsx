"use client";

import { useEffect } from "react";
import { ShieldAlert, X } from "lucide-react";

interface LegalModalProps {
  open: boolean;
  onClose: () => void;
}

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="legal-modal-title"
                className="text-base font-bold text-slate-900 dark:text-white"
              >
                Ketentuan Penggunaan &amp; DMCA
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Kebijakan privasi, hak cipta, dan penggunaan wajar
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="rounded-xl p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          <p>
            <strong className="text-slate-900 dark:text-white">
              1. Tanpa Penyimpanan File:
            </strong>{" "}
            Aplikasi ini tidak menyimpan video, audio, maupun riwayat tautan pengguna di
            server atau database. Semua proses ekstraksi hanya meneruskan tautan publik
            dari penyedia sumber langsung ke perangkatmu.
          </p>
          <p>
            <strong className="text-slate-900 dark:text-white">
              2. Hak Cipta &amp; Tanggung Jawab:
            </strong>{" "}
            Gunakan layanan ini hanya untuk mengunduh konten milikmu sendiri, konten
            berlisensi bebas, atau konten yang telah mendapat izin dari pemilik hak cipta.
            Segala bentuk distribusi ulang tanpa izin bukan merupakan tanggung jawab pengelola.
          </p>
          <p>
            <strong className="text-slate-900 dark:text-white">
              3. Pemberitahuan DMCA:
            </strong>{" "}
            Jika kamu adalah pemilik hak cipta dan yakin suatu tautan atau layanan melanggar
            ketentuanmu, harap hubungi platform sumber tempat video tersebut dihosting karena
            kami tidak meng-host file media apa pun.
          </p>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 items-center justify-center rounded-xl bg-slate-900 px-5 text-xs font-semibold text-white transition hover:bg-slate-700 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
          >
            Mengerti
          </button>
        </div>
      </div>
    </div>
  );
}
