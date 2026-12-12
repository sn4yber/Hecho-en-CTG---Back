import { z } from "zod";

export const createReviewSchema = z.object({
  shortCode: z
    .string()
    .trim()
    .min(4)
    .max(12)
    .regex(/^[A-Za-z0-9]+$/, "El código solo admite letras y números"),
  oneTimeCode: z
    .string()
    .trim()
    .min(4)
    .max(12)
    .regex(/^[A-Za-z0-9]+$/, "El código solo admite letras y números")
    .optional(),
  guestSessionId: z.string().trim().min(8).max(100).optional(),
  rating: z.coerce.number().int().min(1).max(5),
  chargedAsPublished: z.boolean(),
  comment: z.string().trim().max(1000).optional(),
});

export const providerReviewsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export type CreateReviewInput = z.infer<typeof createReviewSchema>;
export type ProviderReviewsQueryInput = z.infer<typeof providerReviewsQuerySchema>;
