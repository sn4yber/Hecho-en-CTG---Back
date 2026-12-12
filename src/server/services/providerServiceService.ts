import "server-only";

import { postgresErrorCode, setAuditActor, withTransaction } from "@/server/db";
import { HttpError } from "@/server/http/errors";
import {
  createProviderService,
  deactivateProviderService,
  findProviderService,
  listProviderServices,
  listPublicProviderServices,
  lockProviderService,
  updateProviderService,
} from "@/server/repositories/providerServiceRepository";
import {
  getProviderProfileById,
  getProviderProfileByUserId,
} from "@/server/repositories/providerRepository";
import type {
  ProviderServiceCreateInput,
  ProviderServiceUpdateInput,
} from "@/shared/schemas/providerServices";

async function requireProvider(userId: string) {
  const provider = await getProviderProfileByUserId(userId);
  if (!provider) {
    throw new HttpError(404, "Perfil de prestador no encontrado");
  }
  return provider;
}

export async function getMyServices(userId: string) {
  const provider = await requireProvider(userId);
  return listProviderServices(provider.id, true);
}

export async function getPublicServices(providerId: string) {
  const provider = await getProviderProfileById(providerId);
  if (!provider || provider.seal?.status !== "ACTIVE") {
    throw new HttpError(404, "Prestador no encontrado");
  }

  return {
    providerId: provider.id,
    businessName: provider.businessName,
    services: await listPublicProviderServices(provider.id),
  };
}

export async function createMyService(
  userId: string,
  input: ProviderServiceCreateInput,
) {
  const provider = await requireProvider(userId);

  try {
    return await withTransaction(async (client) => {
      await setAuditActor(client, userId, "PROVIDER");

      return createProviderService(client, {
        providerId: provider.id,
        name: input.name,
        description: input.description ?? null,
        priceCop: input.priceCop,
        unit: input.unit,
        priceIncludes: input.priceIncludes ?? null,
        priceExcludes: input.priceExcludes ?? null,
        durationMinutes: input.durationMinutes ?? null,
        priceNotes: input.priceNotes ?? null,
        active: input.active,
      });
    });
  } catch (error) {
    if (postgresErrorCode(error) === "23505") {
      throw new HttpError(409, "Ya tienes un servicio con ese nombre");
    }
    throw error;
  }
}

export async function updateMyService(
  userId: string,
  serviceId: string,
  input: ProviderServiceUpdateInput,
) {
  const provider = await requireProvider(userId);

  try {
    return await withTransaction(async (client) => {
      await setAuditActor(client, userId, "PROVIDER");

      const existing = await lockProviderService(client, serviceId);
      if (!existing || existing.providerId !== provider.id) {
        throw new HttpError(404, "Servicio no encontrado");
      }

      return updateProviderService(client, serviceId, {
        name: input.name,
        description: input.description,
        priceCop: input.priceCop,
        unit: input.unit,
        priceIncludes: input.priceIncludes,
        priceExcludes: input.priceExcludes,
        durationMinutes: input.durationMinutes,
        priceNotes: input.priceNotes,
        active: input.active,
      });
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (postgresErrorCode(error) === "23505") {
      throw new HttpError(409, "Ya tienes un servicio con ese nombre");
    }
    throw error;
  }
}

export async function deleteMyService(userId: string, serviceId: string) {
  const provider = await requireProvider(userId);

  return withTransaction(async (client) => {
    await setAuditActor(client, userId, "PROVIDER");

    const existing = await lockProviderService(client, serviceId);
    if (!existing || existing.providerId !== provider.id) {
      throw new HttpError(404, "Servicio no encontrado");
    }

    return deactivateProviderService(client, serviceId);
  });
}

export async function getService(serviceId: string) {
  const service = await findProviderService(serviceId);
  if (!service) {
    throw new HttpError(404, "Servicio no encontrado");
  }
  return service;
}
