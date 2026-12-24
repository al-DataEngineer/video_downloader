import { z } from "zod";

export const AckLogsSchema = z
  .object({
    ids: z
      .array(z.number().int().positive().safe())
      .max(200, "Maksimal 200 ID per permintaan."),
  })
  .strict();

export type AckLogsInput = z.infer<typeof AckLogsSchema>;

export const FEEDBACK_CATEGORIES = [
  "Saran Fitur",
  "Lapor Error",
  "Pujian",
  "Lainnya",
] as const;

export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];

export const FeedbackRequestSchema = z
  .object({
    category: z.enum(FEEDBACK_CATEGORIES).default("Saran Fitur"),
    rating: z
      .number()
      .int()
      .min(1, "Rating minimal 1.")
      .max(5, "Rating maksimal 5.")
      .nullable()
      .optional(),
    name: z
      .string()
      .trim()
      .max(80, "Nama maksimal 80 karakter.")
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    message: z
      .string()
      .trim()
      .min(5, "Masukan minimal 5 karakter.")
      .max(1000, "Masukan maksimal 1000 karakter."),
    // Honeypot anti-spam fields (hidden in UI; bots often fill these)
    company: z.string().max(200).optional(),
    website: z.string().max(200).optional(),
  })
  .strict();

export type FeedbackRequestInput = z.infer<typeof FeedbackRequestSchema>;

export const AckFeedbackSchema = AckLogsSchema;
export type AckFeedbackInput = z.infer<typeof AckFeedbackSchema>;
