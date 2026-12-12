import "server-only";

import { setAuditActor, withTransaction } from "@/server/db";
import { HttpError } from "@/server/http/errors";
import { getProviderProfileByUserId } from "@/server/repositories/providerRepository";
import {
  getSuccessCaseByProvider,
  listAdminSuccessCases,
  listPublishedSuccessCases,
  lockSuccessCase,
  setSuccessCasePublished,
  upsertSuccessCase,
} from "@/server/repositories/successCaseRepository";
import { syncJourney } from "@/server/services/journeyService";
import type {
  SuccessCasePublishInput,
  SuccessCaseQueryInput,
  SuccessCaseUpsertInput,
} from "@/shared/schemas/successCases";

async function requireProvider(userId: string) {
  const provider = await getProviderProfileByUserId(userId);
  if (!provider) {
    throw new HttpError(404, "Perfil de prestador no encontrado");
  }

  return provider;
}

export async function getMySuccessCase(userId: string) {
  const provider = await requireProvider(userId);
  const successCase = await getSuccessCaseByProvider(provider.id);

  return {
    providerId: provider.id,
    businessName: provider.businessName,
    formalizationStatus: provider.formalizationStatus,
    canPublish: provider.formalizationStatus === "FORMALIZED",
    successCase,
  };
}

export async function saveMySuccessCase(
  userId: string,
  input: SuccessCaseUpsertInput,
) {
  const provider = await requireProvider(userId);

  return withTransaction(async (client) => {
    await setAuditActor(client, userId, "PROVIDER");

    return upsertSuccessCase(client, {
      providerId: provider.id,
      consent: input.consent,
      testimonial: input.testimonial ?? null,
      beforeAfter: input.beforeAfter,
      createdBy: userId,
    });
  });
}

export async function getPublishedSuccessCases(query: SuccessCaseQueryInput) {
  return listPublishedSuccessCases(query.limit, query.offset);
}

export async function getAdminSuccessCases(query: SuccessCaseQueryInput) {
  return listAdminSuccessCases({
    published: query.published,
    limit: query.limit,
    offset: query.offset,
  });
}

export async function publishSuccessCase(
  adminUserId: string,
  successCaseId: string,
  input: SuccessCasePublishInput,
) {
  return withTransaction(async (client) => {
    await setAuditActor(client, adminUserId, "ADMIN");

    const existing = await lockSuccessCase(client, successCaseId);
    if (!existing) {
      throw new HttpError(404, "Caso de éxito no encontrado");
    }

    if (input.published) {
      if (!existing.consent) {
        throw new HttpError(409, "El prestador aún no autoriza publicar su caso");
      }
      if (!existing.testimonial) {
        throw new HttpError(409, "Falta el testimonio del prestador");
      }

      const provider = await client.query<{ formalized: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM rnt_records
            WHERE provider_id = $1 AND status = 'ACTIVE'
         ) AS formalized`,
        [existing.providerId],
      );
      if (!provider.rows[0]?.formalized) {
        throw new HttpError(
          409,
          "Solo se publican casos de prestadores con formalización activa",
        );
      }
    }

    const successCase = await setSuccessCasePublished(
      client,
      successCaseId,
      input.published,
    );

    await syncJourney(client, existing.providerId, adminUserId);

    return successCase;
  });
}
