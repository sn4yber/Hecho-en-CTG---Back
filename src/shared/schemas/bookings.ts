import { z } from "zod";

const bookingStatuses = [
  "REQUESTED",
  "CONFIRMED",
  "REJECTED",
  "CANCELLED",
  "COMPLETED",
] as const;

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Usa el formato YYYY-MM-DD")
  .refine((value) => !Number.isNaN(Date.parse(value)), "Fecha inválida");

export const createBookingSchema = z.object({
  providerId: z.uuid(),
  requestedFor: isoDate,
  peopleCount: z.coerce.number().int().min(1).max(50),
  amountCop: z.coerce.number().positive().max(9_999_999_999.99).optional(),
  providerPriceCop: z.coerce.number().positive().max(9_999_999_999.99).optional(),
});

export const bookingStatusSchema = z.object({
  status: z.enum(["CONFIRMED", "REJECTED", "CANCELLED", "COMPLETED"]),
});

export const finalAmountSchema = z.object({
  finalAmountCop: z.coerce.number().positive().max(9_999_999_999.99),
});

export type FinalAmountInput = z.infer<typeof finalAmountSchema>;

export const bookingListQuerySchema = z.object({
  status: z.enum(bookingStatuses).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type BookingStatusInput = z.infer<typeof bookingStatusSchema>;
export type BookingListQueryInput = z.infer<typeof bookingListQuerySchema>;
