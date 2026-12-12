import "server-only";

import { postgresErrorCode, setAuditActor, withTransaction } from "@/server/db";
import { HttpError } from "@/server/http/errors";
import { getProviderProfileByUserId } from "@/server/repositories/providerRepository";
import {
  createTrainingModule,
  findTrainingModule,
  listProviderTraining,
  listTrainingModules,
  updateTrainingModule,
  upsertTrainingProgress,
} from "@/server/repositories/trainingRepository";
import { awardEvent } from "@/server/services/pointService";
import type {
  TrainingModuleCreateInput,
  TrainingModuleUpdateInput,
  TrainingProgressInput,
} from "@/shared/schemas/training";

export async function getPublicTrainingModules() {
  return listTrainingModules(false);
}

export async function getAdminTrainingModules() {
  return listTrainingModules(true);
}

export async function createAdminTrainingModule(
  adminUserId: string,
  input: TrainingModuleCreateInput,
) {
  try {
    return await withTransaction(async (client) => {
      await setAuditActor(client, adminUserId, "ADMIN");

      return createTrainingModule(client, {
        code: input.code,
        position: input.position,
        title: input.title,
        description: input.description ?? null,
        pointsReward: input.pointsReward,
        active: input.active,
      });
    });
  } catch (error) {
    if (postgresErrorCode(error) === "23505") {
      throw new HttpError(
        409,
        "Ya existe un módulo con ese código o posición",
      );
    }
    throw error;
  }
}

export async function updateAdminTrainingModule(
  adminUserId: string,
  moduleId: string,
  input: TrainingModuleUpdateInput,
) {
  const existing = await findTrainingModule(moduleId);
  if (!existing) {
    throw new HttpError(404, "Módulo de capacitación no encontrado");
  }

  try {
    return await withTransaction(async (client) => {
      await setAuditActor(client, adminUserId, "ADMIN");

      return updateTrainingModule(client, moduleId, {
        code: input.code,
        position: input.position,
        title: input.title,
        description: input.description,
        pointsReward: input.pointsReward,
        active: input.active,
      });
    });
  } catch (error) {
    if (postgresErrorCode(error) === "23505") {
      throw new HttpError(
        409,
        "Ya existe un módulo con ese código o posición",
      );
    }
    throw error;
  }
}

export async function getMyTraining(userId: string) {
  const provider = await getProviderProfileByUserId(userId);
  if (!provider) {
    throw new HttpError(404, "Perfil de prestador no encontrado");
  }

  const modules = await listProviderTraining(provider.id);
  const completed = modules.filter((module) => module.status === "DONE").length;
  const total = modules.length;

  return {
    providerId: provider.id,
    modules,
    progress: {
      completed,
      total,
      percent: total > 0 ? Math.round((completed / total) * 100) : 0,
    },
  };
}

export async function updateMyTraining(
  userId: string,
  moduleId: string,
  input: TrainingProgressInput,
) {
  const provider = await getProviderProfileByUserId(userId);
  if (!provider) {
    throw new HttpError(404, "Perfil de prestador no encontrado");
  }

  const trainingModule = await findTrainingModule(moduleId);
  if (!trainingModule || !trainingModule.active) {
    throw new HttpError(404, "Módulo de capacitación no encontrado");
  }

  const progress = await withTransaction(async (client) => {
    await setAuditActor(client, userId, "PROVIDER");

    const updated = await upsertTrainingProgress(client, {
      providerId: provider.id,
      moduleId: trainingModule.id,
      status: input.status,
      evidenceNote: input.evidenceNote ?? null,
    });

    if (input.status === "DONE") {
      await awardEvent(client, {
        eventType: "TRAINING_MODULE_COMPLETED",
        providerId: provider.id,
        referenceType: "TRAINING_MODULE",
        referenceId: trainingModule.id,
        idempotencyKey: `training:${provider.id}:${trainingModule.id}`,
        payload: {
          moduleId: trainingModule.id,
          moduleCode: trainingModule.code,
          pointsReward: trainingModule.pointsReward,
        },
        actorUserId: userId,
        pointsOverride: trainingModule.pointsReward,
      });
    }

    return updated;
  });

  if (input.status === "DONE") {
    const { evaluateProviderLevel } = await import(
      "@/server/services/providerLevelService"
    );
    await evaluateProviderLevel(provider.id);
  }

  return progress;
}
