import "server-only";

import type { PoolClient } from "pg";

import { getDbPool } from "@/server/db";
import type { TouristOnboardingUpdateInput } from "@/shared/schemas/tourists";

export type TouristDocumentType =
  | "PASSPORT"
  | "NATIONAL_ID"
  | "DRIVER_LICENSE"
  | "OTHER";

export interface TouristProfile {
  id: string;
  userId: string;
  displayName: string | null;
  country: string | null;
  countryCode: string | null;
  preferredLanguage: string;
  photoMediaId: string | null;
  photoUrl: string | null;
  documentType: TouristDocumentType | null;
  documentNumber: string | null;
  birthDate: string | null;
  travelPurpose: string | null;
  arrivalDate: string | null;
  departureDate: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  traceabilityConsentAt: Date | null;
  onboardingCompletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface TouristAdminItem {
  id: string;
  userId: string;
  displayName: string | null;
  email: string | null;
  phone: string | null;
  country: string | null;
  countryCode: string | null;
  preferredLanguage: string;
  travelPurpose: string | null;
  arrivalDate: string | null;
  departureDate: string | null;
  onboardingCompletedAt: Date | null;
  createdAt: Date;
}

export interface TouristAdminDetail extends TouristAdminItem {
  documentType: TouristDocumentType | null;
  documentNumber: string | null;
  birthDate: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  traceabilityConsentAt: Date | null;
  updatedAt: Date;
}

const touristSelect = `
  SELECT id,
         user_id AS "userId",
         display_name AS "displayName",
         country,
         country_code AS "countryCode",
         preferred_language AS "preferredLanguage",
         photo_media_id AS "photoMediaId",
         CASE WHEN photo_media_id IS NOT NULL
              THEN '/api/v1/media/' || photo_media_id::text
         END AS "photoUrl",
         document_type AS "documentType",
         document_number AS "documentNumber",
         birth_date::text AS "birthDate",
         travel_purpose AS "travelPurpose",
         arrival_date::text AS "arrivalDate",
         departure_date::text AS "departureDate",
         emergency_contact_name AS "emergencyContactName",
         emergency_contact_phone AS "emergencyContactPhone",
         traceability_consent_at AS "traceabilityConsentAt",
         onboarding_completed_at AS "onboardingCompletedAt",
         created_at AS "createdAt",
         updated_at AS "updatedAt"
    FROM tourists
`;

export async function getTouristProfileByUserId(
  userId: string,
): Promise<TouristProfile | null> {
  const result = await getDbPool().query<TouristProfile>(
    `${touristSelect} WHERE user_id = $1`,
    [userId],
  );

  return result.rows[0] ?? null;
}

export async function lockTouristByUserId(
  client: PoolClient,
  userId: string,
): Promise<TouristProfile | null> {
  const result = await client.query<TouristProfile>(
    `${touristSelect} WHERE user_id = $1 FOR UPDATE`,
    [userId],
  );

  return result.rows[0] ?? null;
}

export async function updateTouristProfile(
  client: PoolClient,
  userId: string,
  input: TouristOnboardingUpdateInput,
): Promise<TouristProfile> {
  const assignments: string[] = [];
  const values: unknown[] = [userId];

  const push = (column: string, value: unknown, cast?: string) => {
    values.push(value);
    assignments.push(
      `${column} = $${values.length}${cast ? `::${cast}` : ""}`,
    );
  };

  if (input.countryCode !== undefined) {
    push("country_code", input.countryCode);
  }
  if (input.country !== undefined) push("country", input.country);
  if (input.documentType !== undefined) {
    push("document_type", input.documentType);
  }
  if (input.documentNumber !== undefined) {
    push("document_number", input.documentNumber);
  }
  if (input.birthDate !== undefined) {
    push("birth_date", input.birthDate, "date");
  }
  if (input.travelPurpose !== undefined) {
    push("travel_purpose", input.travelPurpose);
  }
  if (input.arrivalDate !== undefined) {
    push("arrival_date", input.arrivalDate, "date");
  }
  if (input.departureDate !== undefined) {
    push("departure_date", input.departureDate, "date");
  }
  if (input.preferredLanguage !== undefined) {
    push("preferred_language", input.preferredLanguage);
  }
  if (input.emergencyContactName !== undefined) {
    push("emergency_contact_name", input.emergencyContactName);
  }
  if (input.emergencyContactPhone !== undefined) {
    push("emergency_contact_phone", input.emergencyContactPhone);
  }
  if (input.traceabilityConsent !== undefined) {
    values.push(input.traceabilityConsent);
    assignments.push(
      `traceability_consent_at = CASE WHEN $${values.length}::boolean THEN now() ELSE NULL END`,
    );
  }

  if (assignments.length > 0) {
    await client.query(
      `UPDATE tourists
          SET ${assignments.join(", ")}, updated_at = now()
        WHERE user_id = $1`,
      values,
    );
  }

  const result = await client.query<TouristProfile>(
    `UPDATE tourists
        SET onboarding_completed_at = CASE
              WHEN country_code IS NOT NULL
               AND document_number IS NOT NULL
               AND traceability_consent_at IS NOT NULL
              THEN COALESCE(onboarding_completed_at, now())
              ELSE NULL
            END,
            updated_at = now()
      WHERE user_id = $1
      RETURNING id,
                user_id AS "userId",
                display_name AS "displayName",
                country,
                country_code AS "countryCode",
                preferred_language AS "preferredLanguage",
                photo_media_id AS "photoMediaId",
                CASE WHEN photo_media_id IS NOT NULL
                     THEN '/api/v1/media/' || photo_media_id::text
                END AS "photoUrl",
                document_type AS "documentType",
                document_number AS "documentNumber",
                birth_date::text AS "birthDate",
                travel_purpose AS "travelPurpose",
                arrival_date::text AS "arrivalDate",
                departure_date::text AS "departureDate",
                emergency_contact_name AS "emergencyContactName",
                emergency_contact_phone AS "emergencyContactPhone",
                traceability_consent_at AS "traceabilityConsentAt",
                onboarding_completed_at AS "onboardingCompletedAt",
                created_at AS "createdAt",
                updated_at AS "updatedAt"`,
    [userId],
  );

  return result.rows[0];
}

export async function listTourists(input: {
  countryCode?: string;
  onboardingComplete?: boolean;
  limit: number;
  offset: number;
}): Promise<{ items: TouristAdminItem[]; total: number }> {
  const result = await getDbPool().query<TouristAdminItem & { total: string }>(
    `SELECT t.id,
            t.user_id AS "userId",
            t.display_name AS "displayName",
            u.email,
            u.phone,
            t.country,
            t.country_code AS "countryCode",
            t.preferred_language AS "preferredLanguage",
            t.travel_purpose AS "travelPurpose",
            t.arrival_date::text AS "arrivalDate",
            t.departure_date::text AS "departureDate",
            t.onboarding_completed_at AS "onboardingCompletedAt",
            t.created_at AS "createdAt",
            COUNT(*) OVER() AS total
       FROM tourists t
       JOIN users u ON u.id = t.user_id
      WHERE ($1::text IS NULL OR t.country_code = $1::text)
        AND (
          $2::boolean IS NULL
          OR ($2::boolean AND t.onboarding_completed_at IS NOT NULL)
          OR (NOT $2::boolean AND t.onboarding_completed_at IS NULL)
        )
      ORDER BY t.created_at DESC, t.id
      LIMIT $3 OFFSET $4`,
    [
      input.countryCode ?? null,
      input.onboardingComplete ?? null,
      input.limit,
      input.offset,
    ],
  );

  return {
    total: result.rows[0] ? Number(result.rows[0].total) : 0,
    items: result.rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      displayName: row.displayName,
      email: row.email,
      phone: row.phone,
      country: row.country,
      countryCode: row.countryCode,
      preferredLanguage: row.preferredLanguage,
      travelPurpose: row.travelPurpose,
      arrivalDate: row.arrivalDate,
      departureDate: row.departureDate,
      onboardingCompletedAt: row.onboardingCompletedAt,
      createdAt: row.createdAt,
    })),
  };
}

export async function getTouristAdminDetail(
  touristId: string,
): Promise<TouristAdminDetail | null> {
  const result = await getDbPool().query<TouristAdminDetail>(
    `SELECT t.id,
            t.user_id AS "userId",
            t.display_name AS "displayName",
            u.email,
            u.phone,
            t.country,
            t.country_code AS "countryCode",
            t.preferred_language AS "preferredLanguage",
            t.document_type AS "documentType",
            t.document_number AS "documentNumber",
            t.birth_date::text AS "birthDate",
            t.travel_purpose AS "travelPurpose",
            t.arrival_date::text AS "arrivalDate",
            t.departure_date::text AS "departureDate",
            t.emergency_contact_name AS "emergencyContactName",
            t.emergency_contact_phone AS "emergencyContactPhone",
            t.traceability_consent_at AS "traceabilityConsentAt",
            t.onboarding_completed_at AS "onboardingCompletedAt",
            t.created_at AS "createdAt",
            t.updated_at AS "updatedAt"
       FROM tourists t
       JOIN users u ON u.id = t.user_id
      WHERE t.id = $1`,
    [touristId],
  );

  return result.rows[0] ?? null;
}
