import { z } from "zod";

export const updateProviderSchema = z
  .object({
    businessName: z.string().trim().min(1).max(200).optional(),
    shortDescription: z.string().trim().max(1000).nullable().optional(),
    categoryId: z.uuid().nullable().optional(),
    experienceYears: z.coerce.number().int().min(0).max(80).nullable().optional(),
  })
  .refine(
    (data) =>
      data.businessName !== undefined ||
      data.shortDescription !== undefined ||
      data.categoryId !== undefined ||
      data.experienceYears !== undefined,
    { message: "Envía al menos un campo para actualizar" },
  );

export const providerSearchSchema = z.object({
  barrio: z.uuid().optional(),
  categoria: z.uuid().optional(),
  q: z.string().trim().min(1).max(100).optional(),
  formalization: z
    .enum(["FORMALIZED", "IN_PROCESS", "NOT_FORMALIZED"])
    .optional(),
  sort: z
    .enum(["top", "rating", "sales", "formalized", "recent"])
    .default("top"),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export const referencePriceSchema = z.object({
  amountCop: z.coerce.number().positive().max(9_999_999_999.99),
  unit: z.string().trim().min(1).max(50).optional(),
});

export type UpdateProviderInput = z.infer<typeof updateProviderSchema>;
export type ProviderSearchInput = z.infer<typeof providerSearchSchema>;
export type ReferencePriceInput = z.infer<typeof referencePriceSchema>;
