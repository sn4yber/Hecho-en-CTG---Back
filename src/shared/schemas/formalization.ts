import { z } from "zod";

export const updateFormalizationSchema = z.object({
  status: z.enum(["NOT_STARTED", "IN_PROGRESS", "DONE"]),
  evidenceNote: z.string().trim().max(1000).optional(),
});

export type UpdateFormalizationInput = z.infer<typeof updateFormalizationSchema>;
