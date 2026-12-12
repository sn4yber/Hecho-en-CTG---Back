import { z } from "zod";

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Usa el formato YYYY-MM-DD")
  .refine((value) => !Number.isNaN(Date.parse(value)), "Fecha inválida");

export const touristDocumentTypes = [
  "PASSPORT",
  "NATIONAL_ID",
  "DRIVER_LICENSE",
  "OTHER",
] as const;

/**
 * Campos de onboarding del turista. Se usan tanto en el registro como en
 * PATCH /api/v1/tourists/me. El número de documento es privado.
 */
export const touristOnboardingFields = {
  countryCode: z
    .string()
    .trim()
    .length(2, "Usa el código ISO de 2 letras, por ejemplo CO o US")
    .transform((value) => value.toUpperCase())
    .optional(),
  country: z.string().trim().min(2).max(100).optional(),
  documentType: z.enum(touristDocumentTypes).optional(),
  documentNumber: z.string().trim().min(3).max(50).optional(),
  birthDate: isoDate.optional(),
  travelPurpose: z.string().trim().max(100).optional(),
  arrivalDate: isoDate.optional(),
  departureDate: isoDate.optional(),
  preferredLanguage: z.string().trim().min(2).max(10).optional(),
  emergencyContactName: z.string().trim().max(150).optional(),
  emergencyContactPhone: z.string().trim().max(32).optional(),
  traceabilityConsent: z.boolean().optional(),
};

export const touristOnboardingUpdateSchema = z
  .object(touristOnboardingFields)
  .refine(
    (data) => Object.values(data).some((value) => value !== undefined),
    { message: "Envía al menos un campo para actualizar" },
  )
  .refine(
    (data) =>
      data.documentType === undefined || data.documentNumber !== undefined,
    {
      message: "Si envías documentType también debes enviar documentNumber",
      path: ["documentNumber"],
    },
  )
  .refine(
    (data) =>
      data.documentNumber === undefined || data.documentType !== undefined,
    {
      message: "Si envías documentNumber también debes enviar documentType",
      path: ["documentType"],
    },
  )
  .refine(
    (data) =>
      !data.arrivalDate ||
      !data.departureDate ||
      data.departureDate >= data.arrivalDate,
    {
      message: "La fecha de salida debe ser posterior o igual a la de llegada",
      path: ["departureDate"],
    },
  );

export type TouristOnboardingUpdateInput = z.infer<
  typeof touristOnboardingUpdateSchema
>;

export const touristAdminQuerySchema = z.object({
  countryCode: z
    .string()
    .trim()
    .length(2)
    .transform((value) => value.toUpperCase())
    .optional(),
  onboardingComplete: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export type TouristAdminQueryInput = z.infer<typeof touristAdminQuerySchema>;
