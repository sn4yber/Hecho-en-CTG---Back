import "server-only";

import { HttpError } from "@/server/http/errors";
import {
  getNextTier,
  getProviderPositioning,
  listHostLeaderboard,
  recordTierHistoryIfChanged,
} from "@/server/repositories/positioningRepository";
import {
  getHostByUserId,
  getProviderProfileByUserId,
} from "@/server/repositories/providerRepository";

async function requirePositioning(userId: string) {
  const provider = await getProviderProfileByUserId(userId);
  if (!provider) {
    throw new HttpError(404, "Perfil de prestador no encontrado");
  }

  const positioning = await getProviderPositioning(provider.id);
  if (!positioning) {
    throw new HttpError(404, "Posicionamiento no disponible");
  }

  await recordTierHistoryIfChanged(
    provider.id,
    positioning.score,
    positioning.tier?.id ?? null,
  );

  return positioning;
}

export async function getMyPositioning(userId: string) {
  const positioning = await requirePositioning(userId);
  const nextTier = await getNextTier(positioning.tier?.position ?? null);

  const criteria = nextTier
    ? [
        {
          code: "SCORE",
          label: "Score",
          current: positioning.score,
          required: nextTier.minScore,
          met: positioning.score >= nextTier.minScore,
        },
        {
          code: "SALES",
          label: "Ventas completadas",
          current: positioning.completedBookings,
          required: nextTier.minSales,
          met: positioning.completedBookings >= nextTier.minSales,
        },
        {
          code: "REVIEWS",
          label: "Reseñas",
          current: positioning.reviewCount,
          required: nextTier.minReviews,
          met: positioning.reviewCount >= nextTier.minReviews,
        },
        {
          code: "DAYS_ACTIVE",
          label: "Días activo",
          current: positioning.daysActive,
          required: nextTier.minDaysActive,
          met: positioning.daysActive >= nextTier.minDaysActive,
        },
        {
          code: "FORMALIZATION",
          label: "RNT activo",
          current: positioning.formalizationStatus,
          required: nextTier.requiresFormalization,
          met:
            !nextTier.requiresFormalization ||
            positioning.formalizationStatus === "FORMALIZED",
        },
      ]
    : [];

  return {
    providerId: positioning.providerId,
    businessName: positioning.businessName,
    score: positioning.score,
    tier: positioning.tier,
    nextTier,
    components: {
      rating: positioning.ratingScore,
      sales: positioning.salesScore,
      formalization: positioning.formalizationScore,
      complaints: positioning.complaintScore,
      activity: positioning.activityScore,
      profile: positioning.profileScore,
    },
    metrics: {
      avgRating: positioning.avgRating,
      reviewCount: positioning.reviewCount,
      completedBookings: positioning.completedBookings,
      requestedBookings: positioning.requestedBookings,
      cancelledBookings: positioning.cancelledBookings,
      totalBookings: positioning.totalBookings,
      revenueCop: positioning.revenueCop,
      avgTicketCop: positioning.avgTicketCop,
      lastSaleAt: positioning.lastSaleAt,
      upheldComplaints: positioning.upheldComplaints,
      openComplaints: positioning.openComplaints,
      formalizationStatus: positioning.formalizationStatus,
      daysActive: positioning.daysActive,
    },
    ranks: {
      neighborhood: positioning.neighborhoodRank,
      global: positioning.globalRank,
    },
    criteria,
  };
}

export async function getMyMetrics(userId: string) {
  const positioning = await requirePositioning(userId);

  return {
    providerId: positioning.providerId,
    avgRating: positioning.avgRating,
    reviewCount: positioning.reviewCount,
    completedBookings: positioning.completedBookings,
    requestedBookings: positioning.requestedBookings,
    cancelledBookings: positioning.cancelledBookings,
    totalBookings: positioning.totalBookings,
    conversionRate:
      positioning.totalBookings > 0
        ? Math.round(
            (positioning.completedBookings / positioning.totalBookings) * 100,
          )
        : 0,
    revenueCop: positioning.revenueCop,
    avgTicketCop: positioning.avgTicketCop,
    lastSaleAt: positioning.lastSaleAt,
    upheldComplaints: positioning.upheldComplaints,
    openComplaints: positioning.openComplaints,
    formalizationStatus: positioning.formalizationStatus,
    daysActive: positioning.daysActive,
  };
}

export async function getHostLeaderboard(
  hostUserId: string,
  limit: number,
) {
  const host = await getHostByUserId(hostUserId);
  if (!host) {
    throw new HttpError(404, "Perfil de anfitrión no encontrado");
  }

  const items = await listHostLeaderboard(host.id, limit);
  return { total: items.length, items };
}
