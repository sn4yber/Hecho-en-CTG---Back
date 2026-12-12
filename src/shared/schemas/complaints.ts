import { z } from "zod";

const shortCode = z
  .string()
  .trim()
  .min(4)
  .max(12)
  .regex(/^[A-Za-z0-9]+$/, "El código solo admite letras y números");

export const complaintCategories = [
  "PRICE_ABUSE",
  "HARASSMENT",
  "MISLEADING_ADVERTISING",
  "SAFETY_INSURANCE",
  "FREE_SAMPLE_TRAP",
  "PAYMENT_DEVICE_TAMPERING",
  "DOCUMENT_RETENTION",
  "NO_VISIBLE_PRICE",
  "UNFULFILLED_PACKAGE",
  "OTHER",
] as const;

export const complaintSeverities = [
  "LOW",
  "MEDIUM",
  "HIGH",
  "CRITICAL",
] as const;

export const createComplaintSchema = z
  .object({
    sealId: z.uuid().optional(),
    shortCode: shortCode.optional(),
    category: z.enum(complaintCategories),
    severity: z.enum(complaintSeverities).optional(),
    oneTimeCode: z
      .string()
      .trim()
      .min(4)
      .max(12)
      .regex(/^[A-Za-z0-9]+$/, "El código solo admite letras y números")
      .optional(),
    guestSessionId: z.string().trim().min(8).max(100).optional(),
    description: z.string().trim().min(10).max(2000),
  })
  .refine((data) => data.sealId !== undefined || data.shortCode !== undefined, {
    message: "Envía sealId o shortCode",
  });

export const resolveComplaintSchema = z.object({
  status: z.enum(["UPHELD", "DISMISSED"]),
  resolutionNote: z.string().trim().max(1000).optional(),
});

export const complaintQuerySchema = z.object({
  status: z.enum(["OPEN", "UPHELD", "DISMISSED"]).optional(),
  category: z.enum(complaintCategories).optional(),
  severity: z.enum(complaintSeverities).optional(),
  providerId: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const riskFlagsQuerySchema = z.object({
  riskLevel: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export type ComplaintCategory = (typeof complaintCategories)[number];
export type ComplaintSeverity = (typeof complaintSeverities)[number];
export type CreateComplaintInput = z.infer<typeof createComplaintSchema>;
export type ResolveComplaintInput = z.infer<typeof resolveComplaintSchema>;
export type ComplaintQueryInput = z.infer<typeof complaintQuerySchema>;
export type RiskFlagsQueryInput = z.infer<typeof riskFlagsQuerySchema>;

