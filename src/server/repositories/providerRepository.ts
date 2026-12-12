import "server-only";

import type { PoolClient } from "pg";

import { getDbPool } from "@/server/db";
import type { UpdateProviderInput, ProviderSearchInput } from "@/shared/schemas/providers";

export type ProviderStatus = "PENDING_ENDORSEMENT" | "SEALED" | "PAUSED" | "REVOKED";
export type SealStatus = "ACTIVE" | "PAUSED" | "REVOKED";
export type FormalizationStatus = "FORMALIZED" | "IN_PROCESS" | "NOT_FORMALIZED";

export interface ProviderProfile {
  id: string;
  businessName: string;
  shortDescription: string | null;
  status: ProviderStatus;
  formalizationStatus: FormalizationStatus;
  providerType: "STANDARD" | "VOZ_DEL_BARRIO" | "GUIDE";
  level: "RECONOCIDO" | "CAPACITADO" | "CONFIABLE" | "FORMALIZADO";
  tipVoluntary: boolean;
  priceUnderReview: boolean;
  photoMediaId: string | null;
  photoUrl: string | null;
  priceListMediaId: string | null;
  priceListUrl: string | null;
  experienceYears: number | null;
  neighborhood: { id: string; name: string; city: string };
  host: { id: string; name: string; organizationName: string | null };
  category: { id: string; name: string } | null;
  referencePrice: {
    amountCop: number;
    unit: string;
    definedByHostId: string | null;
    validFrom: Date;
  } | null;
  seal: {
    id: string;
    status: SealStatus;
    shortCode: string;
    grantedAt: Date;
  } | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PublicProviderItem {
  providerId: string;
  neighborhoodId: string;
  neighborhood: string;
  businessName: string;
  shortDescription: string | null;
  category: string | null;
  shortCode: string;
  referencePrice: number | null;
  priceUnit: string | null;
  avgRating: number;
  reviewCount: number;
  formalizationStatus: FormalizationStatus;
  completedBookings: number;
  photoUrl: string | null;
  experienceYears: number | null;
  presentedBy: string | null;
  tipVoluntary: boolean;
  providerType: string;
  level: string;
  tier: { code: string; name: string; position: number } | null;
}

export interface HostAccount {
  id: string;
  userId: string;
  organizationName: string | null;
}

export interface LockedProvider {
  id: string;
  userId: string;
  hostId: string;
  neighborhoodId: string;
  status: ProviderStatus;
  businessName: string;
}

export interface StoredReferencePrice {
  id: string;
  amountCop: number;
  unit: string;
  definedByHostId: string | null;
  validFrom: Date;
}

interface ProviderProfileRow {
  id: string;
  businessName: string;
  shortDescription: string | null;
  status: ProviderStatus;
  providerType: "STANDARD" | "VOZ_DEL_BARRIO" | "GUIDE";
  level: "RECONOCIDO" | "CAPACITADO" | "CONFIABLE" | "FORMALIZADO";
  tipVoluntary: boolean;
  priceUnderReview: boolean;
  photoMediaId: string | null;
  priceListMediaId: string | null;
  experienceYears: number | null;
  createdAt: Date;
  updatedAt: Date;
  neighborhoodId: string;
  neighborhoodName: string;
  neighborhoodCity: string;
  hostId: string;
  hostName: string;
  hostOrganizationName: string | null;
  categoryId: string | null;
  categoryName: string | null;
  referencePriceAmount: string | null;
  referencePriceUnit: string | null;
  referencePriceDefinedByHostId: string | null;
  referencePriceValidFrom: Date | null;
  sealId: string | null;
  sealStatus: SealStatus | null;
  sealShortCode: string | null;
  sealGrantedAt: Date | null;
  formalizationStatus: string | null;
}

const providerProfileSelect = `
  SELECT p.id,
         p.business_name AS "businessName",
         p.short_description AS "shortDescription",
         p.status,
         p.provider_type AS "providerType",
         p.level,
         p.tip_voluntary AS "tipVoluntary",
         p.price_under_review AS "priceUnderReview",
         p.photo_media_id AS "photoMediaId",
         p.price_list_media_id AS "priceListMediaId",
         p.experience_years AS "experienceYears",
         p.created_at AS "createdAt",
         p.updated_at AS "updatedAt",
         n.id AS "neighborhoodId",
         n.name AS "neighborhoodName",
         n.city AS "neighborhoodCity",
         h.id AS "hostId",
         hu.full_name AS "hostName",
         h.organization_name AS "hostOrganizationName",
         c.id AS "categoryId",
         c.name AS "categoryName",
         rp.amount_cop AS "referencePriceAmount",
         rp.unit AS "referencePriceUnit",
         rp.defined_by_host_id AS "referencePriceDefinedByHostId",
         rp.valid_from AS "referencePriceValidFrom",
         s.id AS "sealId",
         s.status AS "sealStatus",
         s.short_code AS "sealShortCode",
         s.granted_at AS "sealGrantedAt",
         COALESCE(rnt.formalization_status, 'NOT_FORMALIZED') AS "formalizationStatus"
    FROM providers p
    JOIN neighborhoods n ON n.id = p.neighborhood_id
    JOIN hosts h ON h.id = p.host_id
    JOIN users hu ON hu.id = h.user_id
    LEFT JOIN service_categories c ON c.id = p.category_id
    LEFT JOIN reference_prices rp
      ON rp.provider_id = p.id AND rp.valid_to IS NULL
    LEFT JOIN seals s
      ON s.provider_id = p.id AND s.status <> 'REVOKED'
    LEFT JOIN LATERAL (
      SELECT CASE
               WHEN rr.status = 'ACTIVE' THEN 'FORMALIZED'
               WHEN rr.status = 'IN_PROCESS' THEN 'IN_PROCESS'
               ELSE 'NOT_FORMALIZED'
             END AS formalization_status
        FROM rnt_records rr
       WHERE rr.provider_id = p.id
       ORDER BY rr.created_at DESC
       LIMIT 1
    ) rnt ON true
`;

function mapProviderProfile(row: ProviderProfileRow): ProviderProfile {
  return {
    id: row.id,
    businessName: row.businessName,
    shortDescription: row.shortDescription,
    status: row.status,
    providerType: row.providerType,
    level: row.level,
    tipVoluntary: row.tipVoluntary,
    priceUnderReview: row.priceUnderReview,
    formalizationStatus: (row.formalizationStatus ?? "NOT_FORMALIZED") as FormalizationStatus,
    photoMediaId: row.photoMediaId,
    photoUrl: row.photoMediaId ? `/api/v1/media/${row.photoMediaId}` : null,
    priceListMediaId: row.priceListMediaId,
    priceListUrl: row.priceListMediaId
      ? `/api/v1/media/${row.priceListMediaId}`
      : null,
    experienceYears: row.experienceYears,
    neighborhood: {
      id: row.neighborhoodId,
      name: row.neighborhoodName,
      city: row.neighborhoodCity,
    },
    host: {
      id: row.hostId,
      name: row.hostName,
      organizationName: row.hostOrganizationName,
    },
    category:
      row.categoryId && row.categoryName
        ? { id: row.categoryId, name: row.categoryName }
        : null,
    referencePrice:
      row.referencePriceAmount !== null && row.referencePriceValidFrom !== null
        ? {
            amountCop: Number(row.referencePriceAmount),
            unit: row.referencePriceUnit ?? "por persona",
            definedByHostId: row.referencePriceDefinedByHostId,
            validFrom: row.referencePriceValidFrom,
          }
        : null,
    seal:
      row.sealId && row.sealStatus && row.sealShortCode && row.sealGrantedAt
        ? {
            id: row.sealId,
            status: row.sealStatus,
            shortCode: row.sealShortCode,
            grantedAt: row.sealGrantedAt,
          }
        : null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function getProviderProfileByUserId(
  userId: string,
): Promise<ProviderProfile | null> {
  const result = await getDbPool().query<ProviderProfileRow>(
    `${providerProfileSelect} WHERE p.user_id = $1`,
    [userId],
  );

  const row = result.rows[0];
  return row ? mapProviderProfile(row) : null;
}

export async function getProviderProfileById(
  providerId: string,
): Promise<ProviderProfile | null> {
  const result = await getDbPool().query<ProviderProfileRow>(
    `${providerProfileSelect} WHERE p.id = $1`,
    [providerId],
  );

  const row = result.rows[0];
  return row ? mapProviderProfile(row) : null;
}

export async function providerExists(providerId: string): Promise<boolean> {
  const result = await getDbPool().query(
    "SELECT 1 FROM providers WHERE id = $1",
    [providerId],
  );

  return (result.rowCount ?? 0) > 0;
}

export async function getHostByUserId(userId: string): Promise<HostAccount | null> {
  const result = await getDbPool().query<HostAccount>(
    `SELECT id, user_id AS "userId", organization_name AS "organizationName"
       FROM hosts
      WHERE user_id = $1`,
    [userId],
  );

  return result.rows[0] ?? null;
}

export async function lockProvider(
  client: PoolClient,
  providerId: string,
): Promise<LockedProvider | null> {
  const result = await client.query<LockedProvider>(
    `SELECT id,
            user_id AS "userId",
            host_id AS "hostId",
            neighborhood_id AS "neighborhoodId",
            status,
            business_name AS "businessName"
       FROM providers
      WHERE id = $1
      FOR UPDATE`,
    [providerId],
  );

  return result.rows[0] ?? null;
}

export async function updateProviderProfile(
  client: PoolClient,
  providerId: string,
  input: UpdateProviderInput,
): Promise<void> {
  const assignments: string[] = [];
  const values: unknown[] = [providerId];

  if (input.businessName !== undefined) {
    values.push(input.businessName);
    assignments.push(`business_name = $${values.length}`);
  }

  if (input.shortDescription !== undefined) {
    values.push(input.shortDescription);
    assignments.push(`short_description = $${values.length}`);
  }

  if (input.categoryId !== undefined) {
    values.push(input.categoryId);
    assignments.push(`category_id = $${values.length}`);
  }

  if (input.experienceYears !== undefined) {
    values.push(input.experienceYears);
    assignments.push(`experience_years = $${values.length}`);
  }

  if (assignments.length === 0) return;

  assignments.push("updated_at = now()");

  await client.query(
    `UPDATE providers SET ${assignments.join(", ")} WHERE id = $1`,
    values,
  );
}

export async function replaceReferencePrice(
  client: PoolClient,
  providerId: string,
  input: {
    amountCop: number;
    unit: string;
    proposedByUserId: string;
    definedByHostId: string | null;
  },
): Promise<StoredReferencePrice> {
  await client.query("SELECT id FROM providers WHERE id = $1 FOR UPDATE", [providerId]);

  await client.query(
    `UPDATE reference_prices
        SET valid_to = now()
      WHERE provider_id = $1
        AND valid_to IS NULL`,
    [providerId],
  );

  const result = await client.query<{
    id: string;
    amountCop: string;
    unit: string;
    definedByHostId: string | null;
    validFrom: Date;
  }>(
    `INSERT INTO reference_prices (
       provider_id, amount_cop, unit, proposed_by_user_id, defined_by_host_id
     )
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id,
               amount_cop AS "amountCop",
               unit,
               defined_by_host_id AS "definedByHostId",
               valid_from AS "validFrom"`,
    [
      providerId,
      input.amountCop,
      input.unit,
      input.proposedByUserId,
      input.definedByHostId,
    ],
  );

  const row = result.rows[0];
  return {
    id: row.id,
    amountCop: Number(row.amountCop),
    unit: row.unit,
    definedByHostId: row.definedByHostId,
    validFrom: row.validFrom,
  };
}

interface PublicProviderBaseRow {
  providerId: string;
  neighborhoodId: string;
  neighborhood: string;
  businessName: string;
  shortDescription: string | null;
  category: string | null;
  shortCode: string;
  referencePrice: string | null;
  priceUnit: string | null;
  avgRating: string;
  reviewCount: string;
  formalizationStatus: string;
  completedBookings: number;
  photoUrl: string | null;
  experienceYears: number | null;
  presentedBy: string | null;
  tipVoluntary: boolean;
  providerType: string;
  level: string;
  tierCode: string | null;
  tierName: string | null;
  tierPosition: number | null;
}

interface PublicProviderRow extends PublicProviderBaseRow {
  total: string;
}

function mapPublicProvider(row: PublicProviderBaseRow): PublicProviderItem {
  return {
    providerId: row.providerId,
    neighborhoodId: row.neighborhoodId,
    neighborhood: row.neighborhood,
    businessName: row.businessName,
    shortDescription: row.shortDescription,
    category: row.category,
    shortCode: row.shortCode,
    referencePrice: row.referencePrice === null ? null : Number(row.referencePrice),
    priceUnit: row.priceUnit,
    avgRating: Number(row.avgRating),
    reviewCount: Number(row.reviewCount),
    formalizationStatus: row.formalizationStatus as FormalizationStatus,
    completedBookings: Number(row.completedBookings),
    photoUrl: row.photoUrl,
    experienceYears: row.experienceYears,
    presentedBy: row.presentedBy,
    tipVoluntary: row.tipVoluntary,
    providerType: row.providerType,
    level: row.level,
    tier:
      row.tierCode && row.tierName && row.tierPosition !== null
        ? {
            code: row.tierCode,
            name: row.tierName,
            position: row.tierPosition,
          }
        : null,
  };
}

export async function listPublicProviders(
  input: ProviderSearchInput,
): Promise<{ items: PublicProviderItem[]; total: number }> {
  const orderBy =
    input.sort === "rating"
      ? `v.avg_rating DESC, v.review_count DESC, ppos.score DESC`
      : input.sort === "sales"
        ? `ppos.completed_bookings DESC, ppos.score DESC`
        : input.sort === "formalized"
          ? `CASE v.formalization_status
               WHEN 'FORMALIZED' THEN 0
               WHEN 'IN_PROCESS' THEN 1
               ELSE 2
             END, ppos.score DESC, v.avg_rating DESC`
          : input.sort === "recent"
            ? `ppos.last_sale_at DESC NULLS LAST, ppos.score DESC`
            : `ppos.tier_position DESC NULLS LAST, ppos.score DESC,
               v.avg_rating DESC, v.review_count DESC, v.business_name`;

  const result = await getDbPool().query<PublicProviderRow>(
    `SELECT v.provider_id AS "providerId",
            v.neighborhood_id AS "neighborhoodId",
            v.neighborhood,
            v.business_name AS "businessName",
            v.short_description AS "shortDescription",
            v.category,
            v.short_code AS "shortCode",
            v.reference_price AS "referencePrice",
            v.price_unit AS "priceUnit",
            v.avg_rating AS "avgRating",
            v.review_count AS "reviewCount",
            v.formalization_status AS "formalizationStatus",
            ppos.completed_bookings AS "completedBookings",
            CASE WHEN p.photo_media_id IS NOT NULL
                 THEN '/api/v1/media/' || p.photo_media_id::text
            END AS "photoUrl",
            p.experience_years AS "experienceYears",
            hu.full_name AS "presentedBy",
            p.tip_voluntary AS "tipVoluntary",
            p.provider_type AS "providerType",
            p.level,
            ppos.tier_code AS "tierCode",
            ppos.tier_name AS "tierName",
            ppos.tier_position AS "tierPosition",
            COUNT(*) OVER() AS total
       FROM v_provider_public v
       JOIN providers p ON p.id = v.provider_id
       JOIN hosts h ON h.id = p.host_id
       JOIN users hu ON hu.id = h.user_id
       JOIN v_provider_positioning ppos ON ppos.provider_id = v.provider_id
      WHERE ($1::uuid IS NULL OR v.neighborhood_id = $1)
        AND NOT p.price_under_review
        AND ($2::uuid IS NULL OR p.category_id = $2)
        AND ($3::text IS NULL OR v.business_name ILIKE '%' || $3 || '%')
        AND ($4::text IS NULL OR v.formalization_status = $4)
      ORDER BY ${orderBy}
      LIMIT $5 OFFSET $6`,
    [
      input.barrio ?? null,
      input.categoria ?? null,
      input.q ?? null,
      input.formalization ?? null,
      input.limit,
      input.offset,
    ],
  );

  return {
    total: result.rows[0] ? Number(result.rows[0].total) : 0,
    items: result.rows.map(mapPublicProvider),
  };
}

export interface ZonePriceRange {
  providerCount: number;
  minCop: number | null;
  maxCop: number | null;
  medianCop: number | null;
  aboveThreshold: boolean;
}

export async function getProviderPriceContext(
  providerId: string,
): Promise<ZonePriceRange | null> {
  const result = await getDbPool().query<ZonePriceRange>(
    `SELECT provider_count AS "providerCount",
            min_cop::float8 AS "minCop",
            max_cop::float8 AS "maxCop",
            median_cop::float8 AS "medianCop",
            above_threshold AS "aboveThreshold"
       FROM v_provider_price_context
      WHERE provider_id = $1`,
    [providerId],
  );

  return result.rows[0] ?? null;
}

export async function evaluateProviderPriceReview(
  client: PoolClient,
  providerId: string,
): Promise<void> {
  await client.query(
    `UPDATE providers p
        SET price_under_review = COALESCE((
              SELECT above_threshold
                FROM v_provider_price_context
               WHERE provider_id = p.id
            ), false),
            updated_at = now()
      WHERE p.id = $1`,
    [providerId],
  );
}

export async function setProviderPriceReview(
  client: PoolClient,
  providerId: string,
  approved: boolean,
): Promise<void> {
  await client.query(
    `UPDATE providers
        SET price_under_review = NOT $2::boolean,
            updated_at = now()
      WHERE id = $1`,
    [providerId, approved],
  );
}

export async function getPublicProviderByShortCode(
  shortCode: string,
): Promise<PublicProviderItem | null> {  const result = await getDbPool().query<PublicProviderBaseRow>(
    `SELECT v.provider_id AS "providerId",
            v.neighborhood_id AS "neighborhoodId",
            v.neighborhood,
            v.business_name AS "businessName",
            v.short_description AS "shortDescription",
            v.category,
            v.short_code AS "shortCode",
            v.reference_price AS "referencePrice",
            v.price_unit AS "priceUnit",
            v.avg_rating AS "avgRating",
            v.review_count AS "reviewCount",
            v.formalization_status AS "formalizationStatus",
            ppos.completed_bookings AS "completedBookings",
            CASE WHEN p.photo_media_id IS NOT NULL
                 THEN '/api/v1/media/' || p.photo_media_id::text
            END AS "photoUrl",
            p.experience_years AS "experienceYears",
            hu.full_name AS "presentedBy",
            p.tip_voluntary AS "tipVoluntary",
            p.provider_type AS "providerType",
            p.level,
            ppos.tier_code AS "tierCode",
            ppos.tier_name AS "tierName",
            ppos.tier_position AS "tierPosition"
       FROM v_provider_public v
       JOIN providers p ON p.id = v.provider_id
       JOIN hosts h ON h.id = p.host_id
       JOIN users hu ON hu.id = h.user_id
       JOIN v_provider_positioning ppos ON ppos.provider_id = v.provider_id
      WHERE v.short_code = $1
        AND NOT p.price_under_review`,
    [shortCode],
  );

  const row = result.rows[0];
  return row ? mapPublicProvider(row) : null;
}
