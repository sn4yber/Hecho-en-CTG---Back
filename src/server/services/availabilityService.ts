import "server-only";

import { postgresErrorCode, setAuditActor, withTransaction } from "@/server/db";
import { HttpError } from "@/server/http/errors";
import {
  createAvailability,
  createBlackoutDate,
  deleteAvailability,
  deleteBlackoutDate,
  findBlackoutDate,
  getAvailabilityForDate,
  listAvailability,
  listBlackoutDates,
  lockAvailability,
  updateAvailability,
} from "@/server/repositories/availabilityRepository";
import {
  getProviderProfileById,
  getProviderProfileByUserId,
} from "@/server/repositories/providerRepository";
import type {
  AvailabilityCreateInput,
  AvailabilityUpdateInput,
  BlackoutDateCreateInput,
} from "@/shared/schemas/availability";

async function requireProvider(userId: string) {
  const provider = await getProviderProfileByUserId(userId);
  if (!provider) {
    throw new HttpError(404, "Perfil de prestador no encontrado");
  }
  return provider;
}

export async function getMyAvailability(userId: string) {
  const provider = await requireProvider(userId);
  const [weekly, blackoutDates] = await Promise.all([
    listAvailability(provider.id, true),
    listBlackoutDates(provider.id),
  ]);

  return { providerId: provider.id, weekly, blackoutDates };
}

export async function addMyAvailability(
  userId: string,
  input: AvailabilityCreateInput,
) {
  const provider = await requireProvider(userId);

  try {
    return await withTransaction(async (client) => {
      await setAuditActor(client, userId, "PROVIDER");

      return createAvailability(client, {
        providerId: provider.id,
        weekday: input.weekday,
        startTime: input.startTime,
        endTime: input.endTime,
        capacity: input.capacity,
        active: input.active,
      });
    });
  } catch (error) {
    if (postgresErrorCode(error) === "23505") {
      throw new HttpError(409, "Ese horario ya existe");
    }
    throw error;
  }
}

export async function updateMyAvailability(
  userId: string,
  availabilityId: string,
  input: AvailabilityUpdateInput,
) {
  const provider = await requireProvider(userId);

  try {
    return await withTransaction(async (client) => {
      await setAuditActor(client, userId, "PROVIDER");

      const existing = await lockAvailability(client, availabilityId);
      if (!existing || existing.providerId !== provider.id) {
        throw new HttpError(404, "Horario no encontrado");
      }

      return updateAvailability(client, availabilityId, input);
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (postgresErrorCode(error) === "23505") {
      throw new HttpError(409, "Ese horario ya existe");
    }
    throw error;
  }
}

export async function deleteMyAvailability(
  userId: string,
  availabilityId: string,
) {
  const provider = await requireProvider(userId);

  return withTransaction(async (client) => {
    await setAuditActor(client, userId, "PROVIDER");

    const existing = await lockAvailability(client, availabilityId);
    if (!existing || existing.providerId !== provider.id) {
      throw new HttpError(404, "Horario no encontrado");
    }

    return deleteAvailability(client, availabilityId);
  });
}

export async function addMyBlackoutDate(
  userId: string,
  input: BlackoutDateCreateInput,
) {
  const provider = await requireProvider(userId);

  try {
    return await withTransaction(async (client) => {
      await setAuditActor(client, userId, "PROVIDER");

      return createBlackoutDate(client, {
        providerId: provider.id,
        date: input.date,
        reason: input.reason ?? null,
      });
    });
  } catch (error) {
    if (postgresErrorCode(error) === "23505") {
      throw new HttpError(409, "Esa fecha ya está bloqueada");
    }
    throw error;
  }
}

export async function deleteMyBlackoutDate(
  userId: string,
  blackoutId: string,
) {
  const provider = await requireProvider(userId);

  return withTransaction(async (client) => {
    await setAuditActor(client, userId, "PROVIDER");

    const existing = await findBlackoutDate(provider.id, blackoutId);
    if (!existing) {
      throw new HttpError(404, "Fecha bloqueada no encontrada");
    }

    return deleteBlackoutDate(client, blackoutId);
  });
}

export async function getPublicAvailability(providerId: string) {
  const provider = await getProviderProfileById(providerId);
  if (!provider || provider.seal?.status !== "ACTIVE") {
    throw new HttpError(404, "Prestador no encontrado");
  }

  const [weekly, blackoutDates] = await Promise.all([
    listAvailability(provider.id, false),
    listBlackoutDates(provider.id),
  ]);

  return {
    providerId: provider.id,
    businessName: provider.businessName,
    weekly,
    blackoutDates,
  };
}

export async function assertProviderAvailableForDate(
  providerId: string,
  date: string,
) {
  const availability = await getAvailabilityForDate(providerId, date);

  if (!availability.configured) return;

  if (availability.blackout) {
    throw new HttpError(409, "El prestador no atiende esa fecha");
  }

  if (availability.windows.length === 0) {
    throw new HttpError(409, "El prestador no atiende ese día");
  }
}
