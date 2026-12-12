import { z } from "zod";

const pagination = {
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
};

export const pointRuleCreateSchema = z.object({
  eventType: z.string().trim().min(3).max(100),
  points: z.coerce.number().int().min(1).max(1_000_000),
  version: z.coerce.number().int().min(1).optional(),
  conditions: z.record(z.string(), z.unknown()).optional(),
  limits: z.record(z.string(), z.unknown()).optional(),
  activate: z.boolean().default(true),
});

export const pointRuleActiveSchema = z.object({
  active: z.boolean(),
});

export const pointRuleQuerySchema = z.object({
  eventType: z.string().trim().min(1).max(100).optional(),
  active: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  ...pagination,
});

export const pointTransactionsQuerySchema = z.object(pagination);

export type PointRuleCreateInput = z.infer<typeof pointRuleCreateSchema>;
export type PointRuleActiveInput = z.infer<typeof pointRuleActiveSchema>;
export type PointRuleQueryInput = z.infer<typeof pointRuleQuerySchema>;
export type PointTransactionsQueryInput = z.infer<
  typeof pointTransactionsQuerySchema
>;
