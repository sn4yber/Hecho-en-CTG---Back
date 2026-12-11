import { z } from "zod";

export const healthResponseSchema = z.object({
  status: z.literal("ok"),
  role: z.literal("backend"),
  runtime: z.string(),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
