import { z } from "zod";

const time = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Usa HH:MM en formato 24 horas");

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Usa el formato YYYY-MM-DD")
  .refine((value) => !Number.isNaN(Date.parse(value)), "Fecha inválida");

export const availabilityCreateSchema = z
  .object({
    weekday: z.coerce.number().int().min(0).max(6),
    startTime: time,
    endTime: time,
    capacity: z.coerce.number().int().min(0).max(10_000).default(0),
    active: z.boolean().default(true),
  })
  .refine((data) => data.endTime > data.startTime, {
    message: "La hora final debe ser posterior a la inicial",
    path: ["endTime"],
  });

export const availabilityUpdateSchema = z
  .object({
    weekday: z.coerce.number().int().min(0).max(6).optional(),
    startTime: time.optional(),
    endTime: time.optional(),
    capacity: z.coerce.number().int().min(0).max(10_000).optional(),
    active: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.weekday !== undefined ||
      data.startTime !== undefined ||
      data.endTime !== undefined ||
      data.capacity !== undefined ||
      data.active !== undefined,
    { message: "Envía al menos un campo para actualizar" },
  )
  .refine(
    (data) =>
      !data.startTime ||
      !data.endTime ||
      data.endTime > data.startTime,
    {
      message: "La hora final debe ser posterior a la inicial",
      path: ["endTime"],
    },
  );

export const blackoutDateCreateSchema = z.object({
  date: isoDate,
  reason: z.string().trim().max(300).optional(),
});

export type AvailabilityCreateInput = z.infer<typeof availabilityCreateSchema>;
export type AvailabilityUpdateInput = z.infer<typeof availabilityUpdateSchema>;
export type BlackoutDateCreateInput = z.infer<
  typeof blackoutDateCreateSchema
>;
