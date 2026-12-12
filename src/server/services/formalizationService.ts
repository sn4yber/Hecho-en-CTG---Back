import "server-only";

import { setAuditActor, withTransaction } from "@/server/db";
import { HttpError } from "@/server/http/errors";
import {
  findFormalizationStep,
  getFormalizationStatus,
  listFormalizationSteps,
  listProviderFormalization,
  upsertFormalizationProgress,
} from "@/server/repositories/formalizationRepository";
import { getProviderProfileByUserId } from "@/server/repositories/providerRepository";
import { touchFormalizationStep } from "@/server/repositories/providerLevelRepository";
import { syncJourney } from "@/server/services/journeyService";
import type { UpdateFormalizationInput } from "@/shared/schemas/formalization";

async function requireProviderId(userId: string): Promise<string> {
  const provider = await getProviderProfileByUserId(userId);
  if (!provider) {
    throw new HttpError(404, "Perfil de prestador no encontrado");
  }

  return provider.id;
}

export async function getFormalizationSteps() {
  return listFormalizationSteps();
}

export async function getMyFormalization(userId: string) {
  const providerId = await requireProviderId(userId);

  return {
    providerId,
    steps: await listProviderFormalization(providerId),
  };
}

export async function updateMyFormalization(
  userId: string,
  stepId: string,
  input: UpdateFormalizationInput,
) {
  const providerId = await requireProviderId(userId);
  const step = await findFormalizationStep(stepId);

  if (!step) {
    throw new HttpError(404, "Paso de formalización no encontrado");
  }

  if (input.status === "DONE" && step.requiresStepId) {
    const previous = await getFormalizationStatus(providerId, step.requiresStepId);
    if (previous !== "DONE") {
      throw new HttpError(409, "Completa el paso anterior primero");
    }
  }

  return withTransaction(async (client) => {
    await setAuditActor(client, userId, "PROVIDER");

    const progress = await upsertFormalizationProgress(client, {
      providerId,
      stepId,
      status: input.status,
      evidenceNote: input.evidenceNote ?? null,
    });

    await touchFormalizationStep(client, providerId);
    await syncJourney(client, providerId, userId);

    return progress;
  });
}
