import { z } from "zod";

export const platformFeeConfigSchema = z
  .object({
    feeRate: z.coerce.number().min(0).max(1),
    maxFeeCapCop: z.coerce.number().min(0).max(100_000_000),
    gatewayShare: z.coerce.number().min(0).max(1),
    formalizationShare: z.coerce.number().min(0).max(1),
    communityShare: z.coerce.number().min(0).max(1),
    platformOpShare: z.coerce.number().min(0).max(1),
  })
  .refine(
    (data) =>
      Math.abs(
        data.gatewayShare +
          data.formalizationShare +
          data.communityShare +
          data.platformOpShare -
          1,
      ) < 0.0001,
    { message: "Las participaciones deben sumar 1" },
  );

export type PlatformFeeConfigInput = z.infer<typeof platformFeeConfigSchema>;
