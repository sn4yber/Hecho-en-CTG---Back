import { z } from "zod";

export const providerServiceCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional(),
  priceCop: z.coerce.number().min(0).max(9_999_999_999.99),
  unit: z.string().trim().min(1).max(50).default("por persona"),
  priceIncludes: z.string().trim().max(1000).optional(),
  priceExcludes: z.string().trim().max(1000).optional(),
  durationMinutes: z.coerce.number().int().min(0).max(10_000).optional(),
  priceNotes: z.string().trim().max(1000).optional(),
  active: z.boolean().default(true),
});

export const providerServiceUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().max(500).nullable().optional(),
    priceCop: z.coerce.number().min(0).max(9_999_999_999.99).optional(),
    unit: z.string().trim().min(1).max(50).optional(),
    priceIncludes: z.string().trim().max(1000).nullable().optional(),
    priceExcludes: z.string().trim().max(1000).nullable().optional(),
    durationMinutes: z.coerce.number().int().min(0).max(10_000).nullable().optional(),
    priceNotes: z.string().trim().max(1000).nullable().optional(),
    active: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.description !== undefined ||
      data.priceCop !== undefined ||
      data.unit !== undefined ||
      data.priceIncludes !== undefined ||
      data.priceExcludes !== undefined ||
      data.durationMinutes !== undefined ||
      data.priceNotes !== undefined ||
      data.active !== undefined,
    { message: "Envía al menos un campo para actualizar" },
  );

export type ProviderServiceCreateInput = z.infer<
  typeof providerServiceCreateSchema
>;
export type ProviderServiceUpdateInput = z.infer<
  typeof providerServiceUpdateSchema
>;
