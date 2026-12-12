import "server-only";

import { postgresErrorCode, setAuditActor, withTransaction } from "@/server/db";
import { HttpError } from "@/server/http/errors";
import { categoryExists } from "@/server/repositories/authRepository";
import {
  getHostByUserId,
  getProviderPriceContext,
  getProviderProfileById,
  getProviderProfileByUserId,
  evaluateProviderPriceReview,
  listPublicProviders,
  lockProvider,
  replaceReferencePrice,
  setProviderPriceReview,
  updateProviderProfile,
  type ProviderProfile,
  type PublicProviderItem,
  type StoredReferencePrice,
} from "@/server/repositories/providerRepository";
import { listPublicProviderServices } from "@/server/repositories/providerServiceRepository";
import { listProviderReviews } from "@/server/repositories/reviewRepository";
import { getProviderPositioning } from "@/server/repositories/positioningRepository";
import { getPublicAvailability } from "@/server/services/availabilityService";
import type {
  ProviderSearchInput,
  ReferencePriceInput,
  UpdateProviderInput,
} from "@/shared/schemas/providers";

const defaultPriceUnit = "por persona";

export async function getMyProvider(userId: string): Promise<ProviderProfile> {
  const provider = await getProviderProfileByUserId(userId);
  if (!provider) {
    throw new HttpError(404, "Perfil de prestador no encontrado");
  }

  return provider;
}

export async function updateMyProvider(
  userId: string,
  input: UpdateProviderInput,
): Promise<ProviderProfile> {
  const provider = await getMyProvider(userId);

  try {
    await withTransaction(async (client) => {
      await setAuditActor(client, userId, "PROVIDER");

      if (input.categoryId !== undefined && input.categoryId !== null) {
        if (!(await categoryExists(client, input.categoryId))) {
          throw new HttpError(400, "La categoría no existe");
        }
      }

      await updateProviderProfile(client, provider.id, input);
    });
  } catch (error) {
    if (postgresErrorCode(error) === "23503") {
      throw new HttpError(400, "Uno de los datos relacionados no es válido");
    }
    throw error;
  }

  return getMyProvider(userId);
}

export async function searchProviders(
  input: ProviderSearchInput,
): Promise<{ items: PublicProviderItem[]; total: number }> {
  return listPublicProviders(input);
}

export async function reviewProviderPrice(
  adminUserId: string,
  providerId: string,
  approved: boolean,
) {
  return withTransaction(async (client) => {
    await setAuditActor(client, adminUserId, "ADMIN");
    await setProviderPriceReview(client, providerId, approved);
    return getProviderProfileById(providerId);
  });
}

export async function getPublicProviderDetail(providerId: string) {  const provider = await getProviderProfileById(providerId);
  if (!provider || provider.seal?.status !== "ACTIVE") {
    throw new HttpError(404, "Prestador no encontrado");
  }

  const priceContext = await getProviderPriceContext(provider.id);
  if (priceContext?.aboveThreshold && provider.priceUnderReview) {
    throw new HttpError(404, "Prestador no encontrado");
  }

  const [services, availability, reviews, positioning] = await Promise.all([
    listPublicProviderServices(provider.id),
    getPublicAvailability(provider.id),
    listProviderReviews(provider.id, 6, 0),
    getProviderPositioning(provider.id),
  ]);

  return {
    provider: {
      id: provider.id,
      businessName: provider.businessName,
      shortDescription: provider.shortDescription,
      photoUrl: provider.photoUrl,
      priceListUrl: provider.priceListUrl,
      experienceYears: provider.experienceYears,
      providerType: provider.providerType,
      level: provider.level,
      tipVoluntary: provider.tipVoluntary,
      presentedBy: provider.host.name,
      neighborhood: provider.neighborhood,
      category: provider.category,
      seal: provider.seal,
      formalizationStatus: provider.formalizationStatus,
      referencePrice: provider.referencePrice
        ? {
            amountCop: provider.referencePrice.amountCop,
            unit: provider.referencePrice.unit,
          }
        : null,
    },
    services,
    availability: {
      weekly: availability.weekly,
      blackoutDates: availability.blackoutDates,
    },
    reviews,
    zonePriceRange: priceContext
      ? {
          providerCount: priceContext.providerCount,
          minCop: priceContext.minCop,
          maxCop: priceContext.maxCop,
          medianCop: priceContext.medianCop,
          aboveThreshold: priceContext.aboveThreshold,
        }
      : null,
    positioning: positioning
      ? {
          tier: positioning.tier,
          completedBookings: positioning.completedBookings,
          avgRating: positioning.avgRating,
          reviewCount: positioning.reviewCount,
          formalizationStatus: positioning.formalizationStatus,
          neighborhoodRank: positioning.neighborhoodRank,
        }
      : null,
  };
}

export async function proposeReferencePrice(
  userId: string,
  input: ReferencePriceInput,
): Promise<StoredReferencePrice> {
  const provider = await getMyProvider(userId);

  return withTransaction(async (client) => {
    await setAuditActor(client, userId, "PROVIDER");

    return replaceReferencePrice(client, provider.id, {
      amountCop: input.amountCop,
      unit: input.unit ?? defaultPriceUnit,
      proposedByUserId: userId,
      definedByHostId: null,
    }).then(async (price) => {
      await evaluateProviderPriceReview(client, provider.id);
      return price;
    });
  });
}

export async function defineReferencePrice(
  hostUserId: string,
  providerId: string,
  input: ReferencePriceInput,
): Promise<StoredReferencePrice> {
  const host = await getHostByUserId(hostUserId);
  if (!host) {
    throw new HttpError(404, "Perfil de anfitrión no encontrado");
  }

  return withTransaction(async (client) => {
    await setAuditActor(client, hostUserId, "HOST");

    const provider = await lockProvider(client, providerId);
    if (!provider) {
      throw new HttpError(404, "Prestador no encontrado");
    }
    if (provider.hostId !== host.id) {
      throw new HttpError(403, "No administras ese prestador");
    }

    return replaceReferencePrice(client, provider.id, {
      amountCop: input.amountCop,
      unit: input.unit ?? defaultPriceUnit,
      proposedByUserId: provider.userId,
      definedByHostId: host.id,
    }).then(async (price) => {
      await evaluateProviderPriceReview(client, provider.id);
      return price;
    });
  });
}
