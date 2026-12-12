import { z } from "zod";

export const updateFormalizationSchema = z.object({
  status: z.enum(["NOT_STARTED", "IN_PROGRESS", "DONE"]),
  evidenceNote: z.string().trim().max(1000).optional(),
});

export type UpdateFormalizationInput = z.infer<typeof updateFormalizationSchema>;

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Usa el formato YYYY-MM-DD")
  .refine((value) => !Number.isNaN(Date.parse(value)), "Fecha inválida");

const rntStatuses = [
  "NOT_VERIFIED",
  "NOT_REQUIRED",
  "NO_RNT",
  "IN_PROCESS",
  "ACTIVE",
  "EXPIRED",
  "SUSPENDED",
  "REJECTED",
] as const;

export const rntUploadSchema = z
  .object({
    rntNumber: z.string().trim().min(1).max(50).optional(),
    registrationDate: isoDate.optional(),
    expirationDate: isoDate.optional(),
    notes: z.string().trim().max(1000).optional(),
    document: z
      .object({
        storageKey: z.string().trim().min(1).max(500),
        fileName: z.string().trim().max(200).optional(),
        mimeType: z.string().trim().max(100).optional(),
        sizeBytes: z.coerce.number().int().min(0).optional(),
      })
      .optional(),
  })
  .refine((data) => data.rntNumber !== undefined || data.document !== undefined, {
    message: "Envía el número de RNT o el soporte",
  })
  .refine(
    (data) =>
      !data.registrationDate ||
      !data.expirationDate ||
      data.expirationDate >= data.registrationDate,
    {
      message: "La expiración debe ser posterior al registro",
      path: ["expirationDate"],
    },
  );

export const rntVerifySchema = z.object({
  status: z.enum(["ACTIVE", "REJECTED", "IN_PROCESS"]),
  notes: z.string().trim().max(1000).optional(),
});

export const rntQuerySchema = z.object({
  status: z.enum(rntStatuses).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export type RntUploadInput = z.infer<typeof rntUploadSchema>;
export type RntVerifyInput = z.infer<typeof rntVerifySchema>;
export type RntQueryInput = z.infer<typeof rntQuerySchema>;
