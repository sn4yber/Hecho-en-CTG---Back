import { z } from "zod";

export const successCaseUpsertSchema = z
  .object({
    consent: z.boolean(),
    testimonial: z.string().trim().min(20).max(1000).nullable().optional(),
    beforeAfter: z.record(z.string(), z.unknown()).default({}),
  })
  .refine(
    (data) =>
      !data.consent ||
      (typeof data.testimonial === "string" && data.testimonial.length >= 20),
    {
      message: "Para dar consentimiento escribe un testimonio de al menos 20 caracteres",
      path: ["testimonial"],
    },
  );

export const successCasePublishSchema = z.object({
  published: z.boolean(),
});

export const successCasePublicQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export const successCaseQuerySchema = z.object({
  published: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export type SuccessCaseUpsertInput = z.infer<typeof successCaseUpsertSchema>;
export type SuccessCasePublishInput = z.infer<typeof successCasePublishSchema>;
export type SuccessCaseQueryInput = z.infer<typeof successCaseQuerySchema>;
