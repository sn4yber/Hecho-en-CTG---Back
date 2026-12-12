import { z } from "zod";

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Usa el formato YYYY-MM-DD")
  .refine((value) => !Number.isNaN(Date.parse(value)), "Fecha inválida");

const documentSchema = z.object({
  storageKey: z.string().trim().min(1).max(500),
  fileName: z.string().trim().max(200).optional(),
  mimeType: z.string().trim().max(100).optional(),
  sizeBytes: z.coerce.number().int().min(0).optional(),
});

const grantStatuses = [
  "DRAFT",
  "SUBMITTED",
  "UNDER_REVIEW",
  "APPROVED",
  "REJECTED",
  "PAID",
  "CLOSED",
  "CANCELLED",
] as const;

export const grantSettingsSchema = z.object({
  pointsRequired: z.coerce.number().int().min(0).max(1_000_000),
  minCompletedBookings: z.coerce.number().int().min(0).max(10_000),
  minDaysActive: z.coerce.number().int().min(0).max(3_650),
  amountCop: z.coerce.number().int().min(0).max(100_000_000),
  requiresTraining: z.boolean(),
});

export const grantRequestSchema = z.object({
  notes: z.string().trim().max(1000).optional(),
  documents: z.array(documentSchema).max(10).optional(),
});

export const grantTransitionSchema = z.object({
  status: z.enum([
    "UNDER_REVIEW",
    "APPROVED",
    "REJECTED",
    "PAID",
    "CLOSED",
  ]),
  notes: z.string().trim().max(1000).optional(),
  budgetId: z.uuid().optional(),
});

export const grantQuerySchema = z.object({
  status: z.enum(grantStatuses).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const programBudgetCreateSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(2)
      .max(50)
      .regex(/^[A-Za-z0-9_-]+$/, "Solo letras, números, guion y guion bajo"),
    name: z.string().trim().min(2).max(200),
    periodStart: isoDate,
    periodEnd: isoDate,
    amountCop: z.coerce.number().int().min(0).max(100_000_000_000),
    active: z.boolean().default(true),
  })
  .refine((data) => data.periodEnd > data.periodStart, {
    message: "El fin del periodo debe ser posterior al inicio",
    path: ["periodEnd"],
  });

export const programBudgetUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(200).optional(),
    periodStart: isoDate.optional(),
    periodEnd: isoDate.optional(),
    amountCop: z.coerce.number().int().min(0).max(100_000_000_000).optional(),
    active: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.periodStart !== undefined ||
      data.periodEnd !== undefined ||
      data.amountCop !== undefined ||
      data.active !== undefined,
    { message: "Envía al menos un campo para actualizar" },
  );

export type GrantSettingsInput = z.infer<typeof grantSettingsSchema>;
export type GrantRequestInput = z.infer<typeof grantRequestSchema>;
export type GrantTransitionInput = z.infer<typeof grantTransitionSchema>;
export type GrantQueryInput = z.infer<typeof grantQuerySchema>;
export type ProgramBudgetCreateInput = z.infer<
  typeof programBudgetCreateSchema
>;
export type ProgramBudgetUpdateInput = z.infer<
  typeof programBudgetUpdateSchema
>;
