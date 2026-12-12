import { z } from "zod";

export const grantSealSchema = z.object({
  reason: z.string().trim().min(3).max(500).optional(),
});

export const sealStatusSchema = z
  .object({
    status: z.enum(["ACTIVE", "PAUSED", "REVOKED"]),
    reason: z.string().trim().min(3).max(500).optional(),
    complaintId: z.uuid().optional(),
  })
  .refine((data) => data.status === "ACTIVE" || data.reason !== undefined, {
    message: "Indica un motivo para pausar o revocar el sello",
    path: ["reason"],
  });

export type GrantSealInput = z.infer<typeof grantSealSchema>;
export type SealStatusInput = z.infer<typeof sealStatusSchema>;
