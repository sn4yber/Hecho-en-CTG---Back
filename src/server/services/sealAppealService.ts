import "server-only";

import { setAuditActor, withTransaction } from "@/server/db";
import { HttpError } from "@/server/http/errors";
import {
  createSealAppeal,
  findPendingAppeal,
  resolveAppeal,
} from "@/server/repositories/sealAppealRepository";
import { getProviderProfileByUserId } from "@/server/repositories/providerRepository";
import { applySealEvent, lockSeal } from "@/server/repositories/sealRepository";

export async function createAppeal(
  userId: string,
  sealId: string,
  reason: string,
) {
  const provider = await getProviderProfileByUserId(userId);
  if (!provider) {
    throw new HttpError(404, "Perfil de prestador no encontrado");
  }

  return withTransaction(async (client) => {
    await setAuditActor(client, userId, "PROVIDER");

    const seal = await lockSeal(client, sealId);
    if (!seal) {
      throw new HttpError(404, "Sello no encontrado");
    }
    if (seal.providerId !== provider.id) {
      throw new HttpError(403, "No puedes apelar ese sello");
    }
    if (seal.status !== "PAUSED") {
      throw new HttpError(409, "Solo se puede apelar un sello pausado");
    }

    return createSealAppeal(client, {
      sealId,
      providerId: provider.id,
      reason,
    });
  });
}

export async function resolveSealAppeal(
  adminUserId: string,
  sealId: string,
  input: { status: "APPROVED" | "REJECTED"; resolution?: string },
) {
  return withTransaction(async (client) => {
    await setAuditActor(client, adminUserId, "ADMIN");

    const seal = await lockSeal(client, sealId);
    if (!seal) {
      throw new HttpError(404, "Sello no encontrado");
    }

    const appeal = await findPendingAppeal(sealId);
    if (!appeal) {
      throw new HttpError(404, "No hay apelación pendiente");
    }

    const resolved = await resolveAppeal(client, {
      appealId: appeal.id,
      adminUserId,
      status: input.status,
      resolution: input.resolution ?? null,
    });

    if (input.status === "APPROVED" && seal.status === "PAUSED") {
      await applySealEvent(client, {
        sealId: seal.id,
        eventType: "REACTIVATED",
        fromStatus: seal.status,
        toStatus: "ACTIVE",
        hostId: seal.hostId,
        reason: "Apelación aprobada por administración",
        complaintId: null,
      });
    }

    return resolved;
  });
}
