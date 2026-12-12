import "server-only";

import { getDbPool } from "@/server/db";

export interface ProviderTier {
  id: string;
  code: string;
  name: string;
  position: number;
  minScore: number;
  minSales: number;
  minReviews: number;
  minDaysActive: number;
  requiresFormalization: boolean;
  benefits: string | null;
  active: boolean;
}

export interface ProviderPositioning {
  providerId: string;
  businessName: string;
  neighborhoodId: string;
  categoryId: string | null;
  providerStatus: string;
  createdAt: Date;
  daysActive: number;
  avgRating: number;
  reviewCount: number;
  completedBookings: number;
  requestedBookings: number;
  cancelledBookings: number;
  totalBookings: number;
  revenueCop: number;
  avgTicketCop: number;
  lastSaleAt: Date | null;
  upheldComplaints: number;
  openComplaints: number;
  formalizationStatus: string;
  hasActiveSeal: boolean;
  hasReferencePrice: boolean;
  profileComplete: boolean;
  ratingScore: number;
  salesScore: number;
  formalizationScore: number;
  complaintScore: number;
  activityScore: number;
  profileScore: number;
  score: number;
  tier: {
    id: string;
    code: string;
    name: string;
    position: number;
    benefits: string | null;
  } | null;
  neighborhoodRank: number;
  globalRank: number;
}

const positioningColumns = `
  provider_id AS "providerId",
  business_name AS "businessName",
  neighborhood_id AS "neighborhoodId",
  category_id AS "categoryId",
  provider_status AS "providerStatus",
  created_at AS "createdAt",
  days_active AS "daysActive",
  avg_rating AS "avgRating",
  review_count AS "reviewCount",
  completed_bookings AS "completedBookings",
  requested_bookings AS "requestedBookings",
  cancelled_bookings AS "cancelledBookings",
  total_bookings AS "totalBookings",
  revenue_cop AS "revenueCop",
  avg_ticket_cop AS "avgTicketCop",
  last_sale_at AS "lastSaleAt",
  upheld_complaints AS "upheldComplaints",
  open_complaints AS "openComplaints",
  formalization_status AS "formalizationStatus",
  has_active_seal AS "hasActiveSeal",
  has_reference_price AS "hasReferencePrice",
  profile_complete AS "profileComplete",
  rating_score AS "ratingScore",
  sales_score AS "salesScore",
  formalization_score AS "formalizationScore",
  complaint_score AS "complaintScore",
  activity_score AS "activityScore",
  profile_score AS "profileScore",
  score,
  tier_id AS "tierId",
  tier_code AS "tierCode",
  tier_name AS "tierName",
  tier_position AS "tierPosition",
  tier_benefits AS "tierBenefits",
  neighborhood_rank AS "neighborhoodRank",
  global_rank AS "globalRank"
`;

function positioningColumnsWithPrefix(prefix: string): string {
  return positioningColumns
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      if (line.includes(" AS ")) {
        const [expression, alias] = line.split(" AS ");
        return `${prefix}.${expression} AS ${alias}`;
      }
      return `${prefix}.${line}`;
    })
    .join("\n");
}

interface PositioningRow {
  providerId: string;
  businessName: string;
  neighborhoodId: string;
  categoryId: string | null;
  providerStatus: string;
  createdAt: Date;
  daysActive: number;
  avgRating: string;
  reviewCount: number;
  completedBookings: number;
  requestedBookings: number;
  cancelledBookings: number;
  totalBookings: number;
  revenueCop: string;
  avgTicketCop: string;
  lastSaleAt: Date | null;
  upheldComplaints: number;
  openComplaints: number;
  formalizationStatus: string;
  hasActiveSeal: boolean;
  hasReferencePrice: boolean;
  profileComplete: boolean;
  ratingScore: string;
  salesScore: string;
  formalizationScore: string;
  complaintScore: string;
  activityScore: string;
  profileScore: string;
  score: string;
  tierId: string | null;
  tierCode: string | null;
  tierName: string | null;
  tierPosition: number | null;
  tierBenefits: string | null;
  neighborhoodRank: string;
  globalRank: string;
}

function mapPositioning(row: PositioningRow): ProviderPositioning {
  return {
    providerId: row.providerId,
    businessName: row.businessName,
    neighborhoodId: row.neighborhoodId,
    categoryId: row.categoryId,
    providerStatus: row.providerStatus,
    createdAt: row.createdAt,
    daysActive: row.daysActive,
    avgRating: Number(row.avgRating),
    reviewCount: row.reviewCount,
    completedBookings: row.completedBookings,
    requestedBookings: row.requestedBookings,
    cancelledBookings: row.cancelledBookings,
    totalBookings: row.totalBookings,
    revenueCop: Number(row.revenueCop),
    avgTicketCop: Number(row.avgTicketCop),
    lastSaleAt: row.lastSaleAt,
    upheldComplaints: row.upheldComplaints,
    openComplaints: row.openComplaints,
    formalizationStatus: row.formalizationStatus,
    hasActiveSeal: row.hasActiveSeal,
    hasReferencePrice: row.hasReferencePrice,
    profileComplete: row.profileComplete,
    ratingScore: Number(row.ratingScore),
    salesScore: Number(row.salesScore),
    formalizationScore: Number(row.formalizationScore),
    complaintScore: Number(row.complaintScore),
    activityScore: Number(row.activityScore),
    profileScore: Number(row.profileScore),
    score: Number(row.score),
    tier:
      row.tierId && row.tierCode && row.tierName && row.tierPosition !== null
        ? {
            id: row.tierId,
            code: row.tierCode,
            name: row.tierName,
            position: row.tierPosition,
            benefits: row.tierBenefits,
          }
        : null,
    neighborhoodRank: Number(row.neighborhoodRank),
    globalRank: Number(row.globalRank),
  };
}

export async function getProviderPositioning(
  providerId: string,
): Promise<ProviderPositioning | null> {
  const result = await getDbPool().query<PositioningRow>(
    `SELECT ${positioningColumns}
       FROM v_provider_positioning
      WHERE provider_id = $1`,
    [providerId],
  );

  const row = result.rows[0];
  return row ? mapPositioning(row) : null;
}

export async function listHostLeaderboard(
  hostId: string,
  limit: number,
): Promise<ProviderPositioning[]> {
  const result = await getDbPool().query<PositioningRow>(
    `SELECT ${positioningColumnsWithPrefix("vp")}
       FROM v_provider_positioning vp
       JOIN providers p ON p.id = vp.provider_id
      WHERE p.host_id = $1
      ORDER BY vp.tier_position DESC NULLS LAST,
               vp.score DESC,
               vp.avg_rating DESC,
               vp.review_count DESC,
               vp.business_name
      LIMIT $2`,
    [hostId, limit],
  );

  return result.rows.map(mapPositioning);
}

export async function listProviderTiers(
  includeInactive = false,
): Promise<ProviderTier[]> {
  const result = await getDbPool().query<{
    id: string;
    code: string;
    name: string;
    position: number;
    minScore: string;
    minSales: number;
    minReviews: number;
    minDaysActive: number;
    requiresFormalization: boolean;
    benefits: string | null;
    active: boolean;
  }>(
    `SELECT id,
            code,
            name,
            position,
            min_score AS "minScore",
            min_sales AS "minSales",
            min_reviews AS "minReviews",
            min_days_active AS "minDaysActive",
            requires_formalization AS "requiresFormalization",
            benefits,
            active
       FROM provider_tiers
      WHERE ($1::boolean OR active)
      ORDER BY position`,
    [includeInactive],
  );

  return result.rows.map((row) => ({
    ...row,
    minScore: Number(row.minScore),
  }));
}

export async function getNextTier(
  currentPosition: number | null,
): Promise<ProviderTier | null> {
  const tiers = await listProviderTiers();
  if (currentPosition === null) {
    return tiers[0] ?? null;
  }

  return tiers.find((tier) => tier.position > currentPosition) ?? null;
}

export async function recordTierHistoryIfChanged(
  providerId: string,
  score: number,
  tierId: string | null,
): Promise<void> {
  const pool = getDbPool();
  const latest = await pool.query<{ toTierId: string | null }>(
    `SELECT to_tier_id AS "toTierId"
       FROM provider_tier_history
      WHERE provider_id = $1
      ORDER BY created_at DESC
      LIMIT 1`,
    [providerId],
  );

  const previousTierId = latest.rows[0]?.toTierId ?? null;
  if (previousTierId === tierId) return;

  await pool.query(
    `INSERT INTO provider_tier_history (
       provider_id, from_tier_id, to_tier_id, score, reason
     )
     VALUES ($1, $2, $3, $4, 'Recálculo de posicionamiento')`,
    [providerId, previousTierId, tierId, score],
  );
}
