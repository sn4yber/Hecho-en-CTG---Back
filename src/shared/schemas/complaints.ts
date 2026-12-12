import { z } from "zod";

const shortCode = z
  .string()
  .trim()
  .min(4)
  .max(12)
  .regex(/^[A-Za-z0-9]+$/, "El código solo admite letras y números");

export const createComplaintSchema = z
  .object({
    sealId: z.uuid().optional(),
    shortCode: shortCode.optional(),
    description: z.string().trim().min(10).max(2000),
  })
  .refine((data) => data.sealId !== undefined || data.shortCode !== undefined, {
    message: "Envía sealId o shortCode",
  });

export const resolveComplaintSchema = z.object({
  status: z.enum(["UPHELD", "DISMISSED"]),
  resolutionNote: z.string().trim().max(1000).optional(),
});

export type CreateComplaintInput = z.infer<typeof createComplaintSchema>;
export type ResolveComplaintInput = z.infer<typeof resolveComplaintSchema>;
