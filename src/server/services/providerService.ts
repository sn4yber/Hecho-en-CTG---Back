import "server-only";

import { postgresErrorCode, setAuditActor, withTransaction } from "@/server/db";
import { HttpError } from "@/server/http/errors";
import { categoryExists } from "@/server/repositories/authRepository";
import {
  getHostByUserId,
  getProviderProfileByUserId,
  listPublicProviders,
  lockProvider,
  replaceReferencePrice,
  updateProviderProfile,
  type ProviderProfile,
  type PublicProviderItem,
  type StoredReferencePrice,
} from "@/server/repositories/providerRepository";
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
    });
  });
}
