import { z } from "zod";

const isoDateTime = z
  .string()
  .trim()
  .refine((value) => !Number.isNaN(Date.parse(value)), "Fecha inválida");

export const adminAuditQuerySchema = z.object({
  table: z.string().trim().min(1).max(50).optional(),
  recordId: z.string().trim().min(1).max(200).optional(),
  actorId: z.uuid().optional(),
  action: z.enum(["INSERT", "UPDATE", "DELETE"]).optional(),
  from: isoDateTime.optional(),
  to: isoDateTime.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export type AdminAuditQueryInput = z.infer<typeof adminAuditQuerySchema>;
