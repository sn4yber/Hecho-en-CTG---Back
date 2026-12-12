import "server-only";

import { postgresErrorCode, setAuditActor, withTransaction } from "@/server/db";
import { HttpError } from "@/server/http/errors";
import type { AuthUser } from "@/server/repositories/authRepository";
import { insertComplaint } from "@/server/repositories/complaintRepository";
import {
  lockProvider,
  providerExists,
} from "@/server/repositories/providerRepository";
import {
  findSealByShortCode,
  getProviderReviewSummary,
  getTouristByUserId,
  hasReviewedProviderToday,
  insertReview,
  listProviderReviews,
} from "@/server/repositories/reviewRepository";
import { redeemOneTimeCode } from "@/server/services/oneTimeCodeService";
import type {
  CreateReviewInput,
  ProviderReviewsQueryInput,
} from "@/shared/schemas/reviews";

export interface CreateReviewResult {
  review: {
    id: string;
    sealId: string;
    providerId: string;
    rating: number;
    comment: string | null;
    channel: string;
    reviewDate: string;
    createdAt: Date;
    author: string;
  };
  provider: {
    id: string;
    businessName: string;
    avgRating: number;
    reviewCount: number;
  };
  priceReportCreated: boolean;
}

export async function createReview(
  user: AuthUser | null,
  input: CreateReviewInput,
): Promise<CreateReviewResult> {
  if (user?.roles.includes("PROVIDER")) {
    throw new HttpError(403, "Un prestador no puede calificar");
  }

  if (!user && (!input.oneTimeCode || !input.guestSessionId)) {
    throw new HttpError(
      400,
      "Para calificar sin cuenta envía oneTimeCode y guestSessionId",
    );
  }

  const tourist = user ? await getTouristByUserId(user.id) : null;
  if (user && !tourist) {
    throw new HttpError(404, "Perfil de turista no encontrado");
  }

  const seal = await findSealByShortCode(input.shortCode.toUpperCase());
  if (!seal) {
    throw new HttpError(404, "Código de sello no encontrado");
  }
  if (seal.status !== "ACTIVE") {
    throw new HttpError(409, "El prestador no tiene un sello activo");
  }

  const comment = input.comment ? input.comment : null;
  const author =
    tourist?.displayName?.trim().split(/\s+/)[0] || "Turista";

  try {
    const review = await withTransaction(async (client) => {
      if (user) {
        await setAuditActor(client, user.id, "TOURIST");
      }

      // Serializa las reseñas del prestador para que la regla "una por día"
      // se cumpla incluso con peticiones concurrentes o sellos nuevos.
      await lockProvider(client, seal.providerId);

      if (
        tourist &&
        (await hasReviewedProviderToday(client, tourist.id, seal.providerId))
      ) {
        throw new HttpError(409, "Ya calificaste a este prestador hoy");
      }

      let oneTimeCodeId: string | null = null;
      if (input.oneTimeCode) {
        const redeemed = await redeemOneTimeCode(client, {
          code: input.oneTimeCode,
          providerId: seal.providerId,
          touristId: tourist?.id ?? null,
          sessionId: input.guestSessionId ?? null,
        });
        oneTimeCodeId = redeemed.id;
      }

      const inserted = await insertReview(client, {
        sealId: seal.id,
        touristId: tourist?.id ?? null,
        guestSessionId: input.guestSessionId ?? null,
        oneTimeCodeId,
        chargedAsPublished: input.chargedAsPublished,
        rating: input.rating,
        comment,
      });

      let priceReportCreated = false;
      if (!input.chargedAsPublished) {
        await insertComplaint(client, {
          sealId: seal.id,
          touristId: tourist?.id ?? null,
          description:
            comment ||
            "El turista reportó que no le cobraron el precio publicado.",
          category: "PRICE_ABUSE",
          severity: "HIGH",
          oneTimeCodeId,
          verifiedPurchase: oneTimeCodeId !== null,
          weight: oneTimeCodeId !== null ? "HIGH" : "LOW",
        });
        priceReportCreated = true;
      }

      return { review: inserted, priceReportCreated };
    });

    const summary = await getProviderReviewSummary(seal.providerId);

    return {
      review: {
        ...review.review,
        providerId: seal.providerId,
        author,
      },
      provider: {
        id: seal.providerId,
        businessName: seal.providerName,
        avgRating: summary.avgRating,
        reviewCount: summary.reviewCount,
      },
      priceReportCreated: review.priceReportCreated,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;

    const code = postgresErrorCode(error);
    if (code === "23505") {
      throw new HttpError(409, "Ya calificaste a este prestador hoy");
    }
    if (code === "P0001") {
      throw new HttpError(409, "No se pudo registrar la calificación");
    }
    throw error;
  }
}

export async function getProviderReviews(
  providerId: string,
  query: ProviderReviewsQueryInput,
) {
  if (!(await providerExists(providerId))) {
    throw new HttpError(404, "Prestador no encontrado");
  }

  return listProviderReviews(providerId, query.limit, query.offset);
}
