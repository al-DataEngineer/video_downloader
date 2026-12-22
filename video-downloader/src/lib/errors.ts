export enum ErrorCode {
  INVALID_REQUEST = "INVALID_REQUEST",
  INVALID_URL = "INVALID_URL",
  UNSUPPORTED_PLATFORM = "UNSUPPORTED_PLATFORM",
  FORBIDDEN_ORIGIN = "FORBIDDEN_ORIGIN",
  BOT_DETECTED = "BOT_DETECTED",
  RATE_LIMITED = "RATE_LIMITED",
  QUOTA_EXCEEDED = "QUOTA_EXCEEDED",
  PROVIDER_NOT_CONFIGURED = "PROVIDER_NOT_CONFIGURED",
  PROVIDER_TIMEOUT = "PROVIDER_TIMEOUT",
  PROVIDER_RATE_LIMITED = "PROVIDER_RATE_LIMITED",
  PROVIDER_AUTH_ERROR = "PROVIDER_AUTH_ERROR",
  PROVIDER_UNAVAILABLE = "PROVIDER_UNAVAILABLE",
  MEDIA_NOT_FOUND = "MEDIA_NOT_FOUND",
  NO_FORMATS_AVAILABLE = "NO_FORMATS_AVAILABLE",
  INTERNAL_ERROR = "INTERNAL_ERROR",
}

interface ErrorSpec {
  status: number;
  message: string;
  retryable: boolean;
}

export const ERROR_SPECS: Record<ErrorCode, ErrorSpec> = {
  [ErrorCode.INVALID_REQUEST]: {
    status: 400,
    message: "Permintaan tidak valid. Periksa kembali tautan yang dikirim.",
    retryable: false,
  },
  [ErrorCode.INVALID_URL]: {
    status: 400,
    message:
      "Tautan tidak valid atau tidak aman. Pastikan menggunakan tautan https:// dari platform yang didukung.",
    retryable: false,
  },
  [ErrorCode.UNSUPPORTED_PLATFORM]: {
    status: 422,
    message:
      "Platform belum didukung. Saat ini kami mendukung TikTok, Instagram, Facebook, X/Twitter, dan YouTube.",
    retryable: false,
  },
  [ErrorCode.FORBIDDEN_ORIGIN]: {
    status: 403,
    message: "Akses ditolak karena asal permintaan tidak diizinkan.",
    retryable: false,
  },
  [ErrorCode.BOT_DETECTED]: {
    status: 403,
    message: "Permintaan ditolak oleh perlindungan anti-bot.",
    retryable: false,
  },
  [ErrorCode.RATE_LIMITED]: {
    status: 429,
    message:
      "Terlalu banyak permintaan dalam waktu singkat. Mohon tunggu sebentar sebelum mencoba lagi.",
    retryable: true,
  },
  [ErrorCode.QUOTA_EXCEEDED]: {
    status: 429,
    message:
      "Kuota ekstraksi per jam sementara tercapai. Silakan coba lagi beberapa saat lagi.",
    retryable: true,
  },
  [ErrorCode.PROVIDER_NOT_CONFIGURED]: {
    status: 503,
    message: "Layanan ekstraksi belum dikonfigurasi pada server.",
    retryable: false,
  },
  [ErrorCode.PROVIDER_TIMEOUT]: {
    status: 504,
    message:
      "Waktu tunggu ke layanan sumber habis. Silakan coba lagi dalam beberapa detik.",
    retryable: true,
  },
  [ErrorCode.PROVIDER_RATE_LIMITED]: {
    status: 429,
    message:
      "Layanan sumber sedang sibuk karena batas kuota. Coba lagi sebentar lagi.",
    retryable: true,
  },
  [ErrorCode.PROVIDER_AUTH_ERROR]: {
    status: 502,
    message:
      "Autentikasi ke layanan ekstraksi bermasalah. Hubungi pengelola situs jika berlanjut.",
    retryable: false,
  },
  [ErrorCode.PROVIDER_UNAVAILABLE]: {
    status: 502,
    message:
      "Layanan ekstraksi sedang mengalami gangguan sementara. Silakan coba lagi.",
    retryable: true,
  },
  [ErrorCode.MEDIA_NOT_FOUND]: {
    status: 404,
    message:
      "Video tidak ditemukan, sudah dihapus, atau bersifat privat. Pastikan tautan dapat diakses secara publik.",
    retryable: false,
  },
  [ErrorCode.NO_FORMATS_AVAILABLE]: {
    status: 422,
    message:
      "Tidak ada format unduhan yang tersedia untuk tautan ini saat ini.",
    retryable: false,
  },
  [ErrorCode.INTERNAL_ERROR]: {
    status: 500,
    message:
      "Terjadi kesalahan internal pada server. Silakan coba beberapa saat lagi.",
    retryable: true,
  },
};

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly status: number;
  public readonly retryable: boolean;
  public readonly retryAfterSeconds?: number;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: ErrorCode,
    options?: {
      message?: string;
      retryAfterSeconds?: number;
      details?: Record<string, unknown>;
      cause?: unknown;
    }
  ) {
    const spec = ERROR_SPECS[code];
    super(options?.message ?? spec.message, { cause: options?.cause });
    this.name = "AppError";
    this.code = code;
    this.status = spec.status;
    this.retryable = spec.retryable;
    this.retryAfterSeconds = options?.retryAfterSeconds;
    this.details = options?.details;
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

export function toAppError(error: unknown): AppError {
  if (isAppError(error)) {
    return error;
  }
  return new AppError(ErrorCode.INTERNAL_ERROR, {
    cause: error,
  });
}
