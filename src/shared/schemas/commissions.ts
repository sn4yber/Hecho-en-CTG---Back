import { z } from "zod";

export const commissionSettingsSchema = z.object({
  baseRatePercent: z.coerce.number().min(0).max(100),
  formalizedRatePercent: z.coerce.number().min(0).max(100),
});

export const commissionEventsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export type CommissionSettingsInput = z.infer<
  typeof commissionSettingsSchema
>;
export type CommissionEventsQueryInput = z.infer<
  typeof commissionEventsQuerySchema
>;
