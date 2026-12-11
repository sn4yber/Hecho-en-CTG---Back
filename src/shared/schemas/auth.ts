import { z } from "zod";

const registrationFields = {
  fullName: z.string().trim().min(2).max(150),
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: z
    .string()
    .min(12)
    .refine((password) => new TextEncoder().encode(password).length <= 72, {
      message: "La contraseña no puede superar 72 bytes",
    }),
  phone: z.string().trim().min(5).max(32).optional(),
  policyVersion: z.string().trim().min(1).max(100),
};

const uniqueNeighborhoodIds = z
  .array(z.string().uuid())
  .min(1)
  .max(50)
  .refine((ids) => new Set(ids).size === ids.length, {
    message: "No se permiten barrios duplicados",
  });

export const registrationSchema = z.discriminatedUnion("role", [
  z.object({
    ...registrationFields,
    role: z.literal("TOURIST"),
  }),
  z.object({
    ...registrationFields,
    role: z.literal("HOST"),
    organizationName: z.string().trim().max(200).optional(),
    neighborhoodIds: uniqueNeighborhoodIds,
  }),
  z.object({
    ...registrationFields,
    role: z.literal("PROVIDER"),
    neighborhoodId: z.string().uuid(),
    hostId: z.string().uuid(),
    categoryId: z.string().uuid().optional(),
    businessName: z.string().trim().min(1).max(200),
    shortDescription: z.string().trim().max(1000).optional(),
  }),
]);

export const loginSchema = z.object({
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: z
    .string()
    .min(1)
    .refine((password) => new TextEncoder().encode(password).length <= 72, {
      message: "La contraseña no puede superar 72 bytes",
    }),
});

export type RegistrationInput = z.infer<typeof registrationSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
