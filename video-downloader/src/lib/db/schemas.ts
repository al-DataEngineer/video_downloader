import { z } from "zod";

export const AckLogsSchema = z.object({
  ids: z
    .array(z.number().int().positive().safe())
    .max(1000, "Maksimal 1000 ID per permintaan."),
});

export type AckLogsInput = z.infer<typeof AckLogsSchema>;

