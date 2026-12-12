import "server-only";

import { getDbPool } from "@/server/db";
import type { ProviderStatus, SealStatus } from "@/server/repositories/providerRepository";

export type AlertStatus = "OPEN" | "REVIEWED";
export type ComplaintStatus = "OPEN" | "UPHELD" | "DISMISSED";

export interface HostProviderListItem {
  id: string;
  businessName: string;
  status: ProviderStatus;
  phone: string | null;
  neighborhood: string;
  category: string | null;
  seal: {
    id: string;
    status: SealStatus;
    shortCode: string;
    grantedAt: Date;
  } | null;
  referencePrice: number | null;
  avgRating: number;
  reviewCount: number;
  createdAt: Date;
}

export interface HostProviderQuery {
  status?: ProviderStatus;
  q?: string;
  limit: number;
  offset: number;
}

export interface HostRatingAlert {
  id: string;
  sealId: string;
  providerId: string;
  businessName: string;
  avgRating: number;
  reviewCount: number;
  threshold: number;
  status: AlertStatus;
  createdAt: Date;
}

export interface HostComplaint {
  id: string;
  sealId: string;
  providerId: string;
  businessName: string;
  description: string;
  status: ComplaintStatus;
  openedAt: Date;
  resolvedAt: Date | null;
  resolutionNote: string | null;
}

export async function listHostProviders(
  hostId: string,
  query: HostProviderQuery,
): Promise<{ items: HostProviderListItem[]; total: number }> {
  const result = await getDbPool().query<{
    id: string;
    businessName: string;
    status: ProviderStatus;
    phone: string | null;
    neighborhood: string;
    category: string | null;
    sealId: string | null;
    sealStatus: SealStatus | null;
    sealShortCode: string | null;
    sealGrantedAt: Date | null;
    referencePrice: string | null;
    avgRating: string;
    reviewCount: string;
    createdAt: Date;
    total: string;
  }>(
    `SELECT p.id,
            p.business_name AS "businessName",
            p.status,
            u.phone,
            n.name AS neighborhood,
            c.name AS category,
            s.id AS "sealId",
            s.status AS "sealStatus",
            s.short_code AS "sealShortCode",
            s.granted_at AS "sealGrantedAt",
            rp.amount_cop AS "referencePrice",
            COALESCE(r.avg_rating, 0) AS "avgRating",
            COALESCE(r.review_count, 0) AS "reviewCount",
            p.created_at AS "createdAt",
            COUNT(*) OVER() AS total
       FROM providers p
       JOIN users u ON u.id = p.user_id
       JOIN neighborhoods n ON n.id = p.neighborhood_id
       LEFT JOIN service_categories c ON c.id = p.category_id
       LEFT JOIN seals s
         ON s.provider_id = p.id AND s.status <> 'REVOKED'
       LEFT JOIN reference_prices rp
         ON rp.provider_id = p.id AND rp.valid_to IS NULL
       LEFT JOIN LATERAL (
         SELECT round(avg(rv.rating), 2) AS avg_rating,
                count(*) AS review_count
           FROM reviews rv
           JOIN seals sx ON sx.id = rv.seal_id
          WHERE sx.provider_id = p.id
       ) r ON true
      WHERE p.host_id = $1
        AND ($2::provider_status IS NULL OR p.status = $2)
        AND ($3::text IS NULL OR p.business_name ILIKE '%' || $3 || '%')
      ORDER BY p.business_name, p.id
      LIMIT $4 OFFSET $5`,
    [
      hostId,
      query.status ?? null,
      query.q ?? null,
      query.limit,
      query.offset,
    ],
  );

  return {
    total: result.rows[0] ? Number(result.rows[0].total) : 0,
    items: result.rows.map((row) => ({
      id: row.id,
      businessName: row.businessName,
      status: row.status,
      phone: row.phone,
      neighborhood: row.neighborhood,
      category: row.category,
      seal:
        row.sealId && row.sealStatus && row.sealShortCode && row.sealGrantedAt
          ? {
              id: row.sealId,
              status: row.sealStatus,
              shortCode: row.sealShortCode,
              grantedAt: row.sealGrantedAt,
            }
          : null,
      referencePrice:
        row.referencePrice === null ? null : Number(row.referencePrice),
      avgRating: Number(row.avgRating),
      reviewCount: Number(row.reviewCount),
      createdAt: row.createdAt,
    })),
  };
}

export async function listHostAlerts(
  hostId: string,
  input: { status?: AlertStatus; limit: number; offset: number },
): Promise<{ items: HostRatingAlert[]; total: number }> {
  const result = await getDbPool().query<{
    id: string;
    sealId: string;
    providerId: string;
    businessName: string;
    avgRating: string;
    reviewCount: string;
    threshold: string;
    status: AlertStatus;
    createdAt: Date;
    total: string;
  }>(
    `SELECT ra.id,
            ra.seal_id AS "sealId",
            s.provider_id AS "providerId",
            p.business_name AS "businessName",
            ra.avg_rating AS "avgRating",
            ra.review_count AS "reviewCount",
            ra.threshold,
            ra.status,
            ra.created_at AS "createdAt",
            COUNT(*) OVER() AS total
       FROM rating_alerts ra
       JOIN seals s ON s.id = ra.seal_id
       JOIN providers p ON p.id = s.provider_id
      WHERE p.host_id = $1
        AND ($2::alert_status IS NULL OR ra.status = $2)
      ORDER BY ra.created_at DESC, ra.id
      LIMIT $3 OFFSET $4`,
    [hostId, input.status ?? null, input.limit, input.offset],
  );

  return {
    total: result.rows[0] ? Number(result.rows[0].total) : 0,
    items: result.rows.map((row) => ({
      id: row.id,
      sealId: row.sealId,
      providerId: row.providerId,
      businessName: row.businessName,
      avgRating: Number(row.avgRating),
      reviewCount: Number(row.reviewCount),
      threshold: Number(row.threshold),
      status: row.status,
      createdAt: row.createdAt,
    })),
  };
}

export async function listHostComplaints(
  hostId: string,
  input: { status?: ComplaintStatus; limit: number; offset: number },
): Promise<{ items: HostComplaint[]; total: number }> {
  const result = await getDbPool().query<
    Omit<HostComplaint, "id"> & { id: string; total: string }
  >(
    `SELECT c.id,
            c.seal_id AS "sealId",
            s.provider_id AS "providerId",
            p.business_name AS "businessName",
            c.description,
            c.status,
            c.opened_at AS "openedAt",
            c.resolved_at AS "resolvedAt",
            c.resolution_note AS "resolutionNote",
            COUNT(*) OVER() AS total
       FROM complaints c
       JOIN seals s ON s.id = c.seal_id
       JOIN providers p ON p.id = s.provider_id
      WHERE p.host_id = $1
        AND ($2::complaint_status IS NULL OR c.status = $2)
      ORDER BY c.opened_at DESC, c.id
      LIMIT $3 OFFSET $4`,
    [hostId, input.status ?? null, input.limit, input.offset],
  );

  return {
    total: result.rows[0] ? Number(result.rows[0].total) : 0,
    items: result.rows.map((row) => ({
      id: row.id,
      sealId: row.sealId,
      providerId: row.providerId,
      businessName: row.businessName,
      description: row.description,
      status: row.status,
      openedAt: row.openedAt,
      resolvedAt: row.resolvedAt,
      resolutionNote: row.resolutionNote,
    })),
  };
}
