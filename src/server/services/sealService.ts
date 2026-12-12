import "server-only";

import { postgresErrorCode, setAuditActor, withTransaction } from "@/server/db";
import { HttpError } from "@/server/http/errors";
import { findOpenComplaintForSeal } from "@/server/repositories/complaintRepository";
import {
  getHostByUserId,
  lockProvider,
} from "@/server/repositories/providerRepository";
import {
  applySealEvent,
  createSeal,
  lockSeal,
  type SealEventType,
  type SealRecord,
  type SealStatus,
} from "@/server/repositories/sealRepository";
import type { GrantSealInput, SealStatusInput } from "@/shared/schemas/seals";

function resolveTransition(
  from: SealStatus,
  to: SealStatus,
): SealEventType | null {
  if (from === to) return null;
  if (from === "ACTIVE" && to === "PAUSED") return "PAUSED";
  if (from === "PAUSED" && to === "ACTIVE") return "REACTIVATED";
  if (from !== "REVOKED" && to === "REVOKED") return "REVOKED";
  return null;
}

export async function grantSeal(
  hostUserId: string,
  providerId: string,
  input: GrantSealInput,
): Promise<SealRecord> {
  const host = await getHostByUserId(hostUserId);
  if (!host) {
    throw new HttpError(404, "Perfil de anfitrión no encontrado");
  }

  try {
    return await withTransaction(async (client) => {
      await setAuditActor(client, hostUserId, "HOST");

      const provider = await lockProvider(client, providerId);
      if (!provider) {
        throw new HttpError(404, "Prestador no encontrado");
      }
      if (provider.hostId !== host.id) {
        throw new HttpError(403, "No administras ese prestador");
      }

      return createSeal(client, {
        providerId: provider.id,
        hostId: host.id,
        reason: input.reason ?? null,
      });
    });
  } catch (error) {
    const code = postgresErrorCode(error);
    if (code === "23505") {
      throw new HttpError(409, "El prestador ya tiene un sello vigente");
    }
    if (code === "23503" || code === "23514") {
      throw new HttpError(400, "No se pudo otorgar el sello con esos datos");
    }
    throw error;
  }
}

export async function changeSealStatus(
  hostUserId: string,
  sealId: string,
  input: SealStatusInput,
): Promise<SealRecord> {
  const host = await getHostByUserId(hostUserId);
  if (!host) {
    throw new HttpError(404, "Perfil de anfitrión no encontrado");
  }

  return withTransaction(async (client) => {
    await setAuditActor(client, hostUserId, "HOST");

    const seal = await lockSeal(client, sealId);
    if (!seal) {
      throw new HttpError(404, "Sello no encontrado");
    }
    if (seal.hostId !== host.id) {
      throw new HttpError(403, "No administras ese sello");
    }
    if (seal.status === input.status) {
      throw new HttpError(409, `El sello ya está en estado ${seal.status}`);
    }

    const eventType = resolveTransition(seal.status, input.status);
    if (!eventType) {
      throw new HttpError(
        409,
        `No se puede cambiar el sello de ${seal.status} a ${input.status}`,
      );
    }

    if (input.complaintId) {
      if (input.status === "ACTIVE") {
        throw new HttpError(400, "No se puede reactivar un sello con una queja");
      }
      if (!(await findOpenComplaintForSeal(client, input.complaintId, seal.id))) {
        throw new HttpError(
          400,
          "La queja no existe, no pertenece al sello o ya fue resuelta",
        );
      }
    }

    return applySealEvent(client, {
      sealId: seal.id,
      eventType,
      fromStatus: seal.status,
      toStatus: input.status,
      hostId: host.id,
      reason: input.reason ?? null,
      complaintId: input.complaintId ?? null,
    });
  });
}
