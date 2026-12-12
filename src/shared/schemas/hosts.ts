import { z } from "zod";

import { complaintCategories, complaintSeverities } from "./complaints";

const pagination = {
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).default(0),
};

export const hostProviderQuerySchema = z.object({
  status: z
    .enum(["PENDING_ENDORSEMENT", "SEALED", "PAUSED", "REVOKED"])
    .optional(),
  q: z.string().trim().min(1).max(100).optional(),
  ...pagination,
});

export const hostAlertQuerySchema = z.object({
  status: z.enum(["OPEN", "REVIEWED"]).optional(),
  ...pagination,
});

export const hostComplaintQuerySchema = z.object({
  status: z.enum(["OPEN", "UPHELD", "DISMISSED"]).optional(),
  category: z.enum(complaintCategories).optional(),
  severity: z.enum(complaintSeverities).optional(),
  providerId: z.uuid().optional(),
  ...pagination,
});

export type HostProviderQueryInput = z.infer<typeof hostProviderQuerySchema>;
export type HostAlertQueryInput = z.infer<typeof hostAlertQuerySchema>;
export type HostComplaintQueryInput = z.infer<typeof hostComplaintQuerySchema>;
