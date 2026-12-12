import { z } from "zod";

export const providerServiceCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional(),
  priceCop: z.coerce.number().min(0).max(9_999_999_999.99),
  unit: z.string().trim().min(1).max(50).default("por persona"),
  active: z.boolean().default(true),
});

export const providerServiceUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().max(500).nullable().optional(),
    priceCop: z.coerce.number().min(0).max(9_999_999_999.99).optional(),
    unit: z.string().trim().min(1).max(50).optional(),
    active: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.description !== undefined ||
      data.priceCop !== undefined ||
      data.unit !== undefined ||
      data.active !== undefined,
    { message: "Envía al menos un campo para actualizar" },
  );

export type ProviderServiceCreateInput = z.infer<
  typeof providerServiceCreateSchema
>;
export type ProviderServiceUpdateInput = z.infer<
  typeof providerServiceUpdateSchema
>;
