import { z } from "zod";

import { passwordSchema } from "@/shared/schemas/auth";
import { referencePriceSchema } from "@/shared/schemas/providers";

export const assistedProviderSchema = z.object({
  fullName: z.string().trim().min(2).max(150),
  phone: z.string().trim().min(5).max(32),
  neighborhoodId: z.uuid(),
  categoryId: z.uuid().optional(),
  businessName: z.string().trim().min(1).max(200),
  shortDescription: z.string().trim().max(1000).optional(),
  policyVersion: z.string().trim().min(1).max(100),
  referencePrice: referencePriceSchema.optional(),
});

export const claimAccountSchema = z.object({
  token: z.string().trim().min(20).max(200),
  email: z
    .string()
    .trim()
    .email()
    .max(254)
    .transform((email) => email.toLowerCase()),
  password: passwordSchema,
});

export const shortCodeSchema = z
  .string()
  .trim()
  .min(4)
  .max(12)
  .regex(/^[A-Za-z0-9]+$/, "El código solo admite letras y números");

export type AssistedProviderInput = z.infer<typeof assistedProviderSchema>;
export type ClaimAccountInput = z.infer<typeof claimAccountSchema>;
