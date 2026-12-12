import { z } from "zod";

import { touristOnboardingFields } from "./tourists";

export const passwordSchema = z
  .string()
  .min(12, "La contraseña debe tener al menos 12 caracteres")
  .refine((password) => new TextEncoder().encode(password).length <= 72, {
    message: "La contraseña no puede superar 72 bytes",
  });

const registrationFields = {
  fullName: z.string().trim().min(2).max(150),
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: passwordSchema,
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
    ...touristOnboardingFields,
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

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(20).max(500),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1)
      .refine((password) => new TextEncoder().encode(password).length <= 72, {
        message: "La contraseña no puede superar 72 bytes",
      }),
    newPassword: passwordSchema,
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: "La nueva contraseña debe ser diferente a la actual",
  });

export const updateProfileSchema = z
  .object({
    fullName: z.string().trim().min(2).max(150).optional(),
    phone: z.string().trim().min(5).max(32).nullable().optional(),
  })
  .refine((data) => data.fullName !== undefined || data.phone !== undefined, {
    message: "Envía al menos un campo para actualizar",
  });

export type RegistrationInput = z.infer<typeof registrationSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
