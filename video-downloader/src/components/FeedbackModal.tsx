"use client";

import { FormEvent, useEffect, useState } from "react";
import {
  CheckCircle2,
  Loader2,
  MessageSquarePlus,
  Send,
  Star,
  X,
} from "lucide-react";
import {
  FEEDBACK_CATEGORIES,
  type FeedbackCategory,
} from "@/lib/db/schemas";

interface FeedbackModalProps {
  open: boolean;
  onClose: () => void;
  onNotify?: (tone: "success" | "error" | "info", text: string) => void;
}

const MAX_MESSAGE_LEN = 1000;
const MIN_MESSAGE_LEN = 5;

export function FeedbackModal({ open, onClose, onNotify }: FeedbackModalProps) {
  const [category, setCategory] = useState<FeedbackCategory>("Saran Fitur");
  const [rating, setRating] = useState<number | null>(null);
  const [hoveredStar, setHoveredStar] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [company, setCompany] = useState(""); // honeypot
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const resetForm = () => {
    setCategory("Saran Fitur");
    setRating(null);
    setHoveredStar(null);
    setName("");
    setMessage("");
    setCompany("");
    setErrorMsg(null);
    setSubmitted(false);
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSubmitting) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isSubmitting, onClose, open]);

  useEffect(() => {
    if (!submitted) return;
    const timer = setTimeout(() => {
      resetForm();
      onClose();
    }, 2200);
    return () => clearTimeout(timer);
  }, [onClose, submitted]);

  if (!open) return null;

  const trimmedLen = message.trim().length;
  const canSubmit = trimmedLen >= MIN_MESSAGE_LEN && !isSubmitting;
  const displayStars = hoveredStar ?? rating ?? 0;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (trimmedLen < MIN_MESSAGE_LEN) {
      setErrorMsg(`Masukan minimal ${MIN_MESSAGE_LEN} karakter.`);
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const response = await fetch("/api/v1/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          rating,
          name: name.trim() || null,
          message: message.trim(),
          company,
        }),
      });

      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: { message?: string };
      } | null;

      if (!response.ok || !data?.ok) {
        setErrorMsg(
          data?.error?.message ?? "Gagal mengirim masukan. Silakan coba lagi."
        );
        return;
      }

      setSubmitted(true);
      onNotify?.("success", "Terima kasih! Masukan Anda sudah terkirim.");
    } catch {
      setErrorMsg("Koneksi bermasalah. Silakan periksa internet dan coba lagi.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm animate-fade-in sm:p-6"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        className="flex max-h-[78dvh] w-full max-w-[92vw] flex-col overflow-hidden rounded-3xl border border-green-400/55 bg-slate-950/80 shadow-2xl shadow-black/50 backdrop-blur-xl sm:max-h-[86dvh] sm:max-w-lg"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-green-400/35 px-4 py-3.5 sm:gap-4 sm:px-6 sm:py-5">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-green-400/45 bg-green-500/15 text-green-300 sm:h-10 sm:w-10">
              <MessageSquarePlus className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div>
              <h2
                id="feedback-modal-title"
                className="text-sm font-bold text-white sm:text-lg"
              >
                Kasih Masukan Anda
              </h2>
              <p className="text-[11px] text-slate-300/85 sm:text-xs">
                Bantu kami bikin web ini makin cepat dan nyaman dipakai.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!isSubmitting) onClose();
            }}
            aria-label="Tutup modal masukan"
            className="rounded-xl p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4 sm:h-5 sm:w-5" />
          </button>
        </div>

        {/* Body */}
        {submitted ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-10 text-center animate-fade-in sm:py-12">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-green-400/45 bg-green-500/20 text-green-300 sm:h-14 sm:w-14">
              <CheckCircle2 className="h-7 w-7 sm:h-8 sm:w-8" />
            </div>
            <h3 className="text-base font-bold text-white sm:text-lg">
              Terima kasih!
            </h3>
            <p className="max-w-xs text-xs text-slate-200/90 sm:text-sm">
              Masukan Anda sudah terkirim dan akan segera kami baca.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5 overflow-y-auto px-4 py-4 sm:space-y-4 sm:px-6 sm:py-5" noValidate>
            {/* Hidden honeypot anti-spam field */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -left-[9999px] h-0 w-0 overflow-hidden opacity-0"
            >
              <label htmlFor="feedback-company">Company</label>
              <input
                id="feedback-company"
                name="company"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
              />
            </div>

            {/* Category pills */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-100">
                Kategori
              </label>
              <div className="flex flex-wrap gap-1.5 sm:gap-2">
                {FEEDBACK_CATEGORIES.map((item) => {
                  const active = category === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => setCategory(item)}
                      className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition sm:px-3.5 sm:py-1.5 sm:text-xs ${
                        active
                          ? "border-green-400 bg-green-500 text-white shadow-sm shadow-green-500/25"
                          : "border-green-400/45 bg-slate-900/70 text-slate-200 hover:bg-green-500/20 hover:text-green-200"
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional 1-5 Star Rating */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-100">
                  Penilaian <span className="font-normal text-slate-400">(Opsional)</span>
                </label>
                {rating !== null && (
                  <button
                    type="button"
                    onClick={() => setRating(null)}
                    className="text-[11px] font-medium text-slate-300 hover:text-white"
                  >
                    Hapus rating
                  </button>
                )}
              </div>
              <div
                className="flex items-center gap-1"
                onMouseLeave={() => setHoveredStar(null)}
              >
                {[1, 2, 3, 4, 5].map((star) => {
                  const filled = star <= displayStars;
                  return (
                    <button
                      key={star}
                      type="button"
                      disabled={isSubmitting}
                      aria-label={`Beri rating ${star} bintang`}
                      onMouseEnter={() => setHoveredStar(star)}
                      onClick={() => setRating(star)}
                      className="rounded-lg p-1 transition hover:scale-110 focus:outline-none focus:ring-2 focus:ring-green-400"
                    >
                      <Star
                        className={`h-5 w-5 transition sm:h-6 sm:w-6 ${
                          filled
                            ? "fill-amber-400 text-amber-400"
                            : "text-slate-600"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Name / IG */}
            <div className="space-y-1">
              <label
                htmlFor="feedback-name"
                className="block text-xs font-semibold text-slate-100"
              >
                Nama / IG <span className="font-normal text-slate-400">(Opsional)</span>
              </label>
              <input
                id="feedback-name"
                type="text"
                maxLength={80}
                disabled={isSubmitting}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Andi / @amddlystd.al___"
                className="h-9 w-full rounded-xl border border-green-400/45 bg-slate-900/75 px-3 text-xs text-white placeholder:text-slate-400 transition focus:border-green-300 focus:outline-none focus:ring-4 focus:ring-green-400/20 disabled:opacity-60 sm:h-10 sm:px-3.5 sm:text-sm"
              />
            </div>

            {/* Message textarea with char counter */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="feedback-message"
                  className="text-xs font-semibold text-slate-100"
                >
                  Masukan Anda <span className="text-rose-400">*</span>
                </label>
                <span className="text-[11px] text-slate-400">
                  {message.length}/{MAX_MESSAGE_LEN}
                </span>
              </div>
              <textarea
                id="feedback-message"
                rows={3}
                maxLength={MAX_MESSAGE_LEN}
                required
                disabled={isSubmitting}
                value={message}
                onChange={(e) => {
                  setMessage(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="Tulis saran fitur, laporan error, atau pengalamanmu menggunakan web ini..."
                className="w-full resize-none rounded-xl border border-green-400/45 bg-slate-900/75 p-3 text-xs text-white placeholder:text-slate-400 transition focus:border-green-300 focus:outline-none focus:ring-4 focus:ring-green-400/20 disabled:opacity-60 sm:p-3.5 sm:text-sm"
              />
            </div>

            {errorMsg && (
              <p className="rounded-xl border border-rose-400/40 bg-rose-950/60 px-3 py-2 text-xs font-medium text-rose-200">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={!canSubmit}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-2xl border border-green-400/75 bg-green-500 px-5 text-xs font-semibold text-white shadow-sm shadow-green-500/25 transition hover:bg-green-600 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-55 sm:h-11 sm:text-sm"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Mengirim...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  Kirim Masukan
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

