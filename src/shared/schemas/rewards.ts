import { z } from "zod";

const pagination = {
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
};

const rewardTypes = [
  "FORMALIZATION_GRANT",
  "MATERIALS",
  "VISIBILITY",
  "TRAINING",
  "OTHER",
] as const;

const redemptionStatuses = [
  "REQUESTED",
  "APPROVED",
  "REJECTED",
  "DELIVERED",
  "CANCELLED",
] as const;

export const rewardCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(50)
    .regex(/^[A-Za-z0-9_-]+$/, "Solo letras, números, guion y guion bajo"),
  name: z.string().trim().min(2).max(200),
  description: z.string().trim().max(1000).optional(),
  rewardType: z.enum(rewardTypes),
  pointsRequired: z.coerce.number().int().min(1).max(1_000_000),
  stock: z.coerce.number().int().min(0).nullable().optional(),
  active: z.boolean().default(true),
});

export const rewardUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(200).optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    pointsRequired: z.coerce.number().int().min(1).max(1_000_000).optional(),
    stock: z.coerce.number().int().min(0).nullable().optional(),
    active: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.description !== undefined ||
      data.pointsRequired !== undefined ||
      data.stock !== undefined ||
      data.active !== undefined,
    { message: "Envía al menos un campo para actualizar" },
  );

export const rewardQuerySchema = z.object({
  active: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  rewardType: z.enum(rewardTypes).optional(),
  ...pagination,
});

export const redemptionCreateSchema = z.object({
  rewardId: z.uuid(),
  idempotencyKey: z.string().trim().min(8).max(100),
  notes: z.string().trim().max(500).optional(),
});

export const redemptionQuerySchema = z.object({
  status: z.enum(redemptionStatuses).optional(),
  ...pagination,
});

export const redemptionReviewSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED", "DELIVERED"]),
  notes: z.string().trim().max(500).optional(),
});

export type RewardCreateInput = z.infer<typeof rewardCreateSchema>;
export type RewardUpdateInput = z.infer<typeof rewardUpdateSchema>;
export type RewardQueryInput = z.infer<typeof rewardQuerySchema>;
export type RedemptionCreateInput = z.infer<typeof redemptionCreateSchema>;
export type RedemptionQueryInput = z.infer<typeof redemptionQuerySchema>;
export type RedemptionReviewInput = z.infer<typeof redemptionReviewSchema>;
