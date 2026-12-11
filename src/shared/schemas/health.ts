import { z } from "zod";

export const healthResponseSchema = z.object({
  status: z.literal("ok"),
  architecture: z.literal("monolith-client-server"),
  runtime: z.string(),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
