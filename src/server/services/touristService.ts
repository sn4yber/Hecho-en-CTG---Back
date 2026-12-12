import "server-only";

import { setAuditActor, withTransaction } from "@/server/db";
import { HttpError } from "@/server/http/errors";
import {
  getTouristAdminDetail,
  getTouristProfileByUserId,
  listTourists,
  lockTouristByUserId,
  updateTouristProfile,
  type TouristProfile,
} from "@/server/repositories/touristRepository";
import type { TouristOnboardingUpdateInput } from "@/shared/schemas/tourists";

function withOnboardingFlag(profile: TouristProfile) {
  const onboardingComplete = profile.onboardingCompletedAt !== null;

  return {
    ...profile,
    onboardingComplete,
    missingOnboardingFields: [
      !profile.countryCode ? "countryCode" : null,
      !profile.documentType ? "documentType" : null,
      !profile.documentNumber ? "documentNumber" : null,
      !profile.traceabilityConsentAt ? "traceabilityConsent" : null,
    ].filter(Boolean),
  };
}

async function requireTourist(userId: string) {
  const tourist = await getTouristProfileByUserId(userId);
  if (!tourist) {
    throw new HttpError(404, "Perfil de turista no encontrado");
  }
  return tourist;
}

export async function getMyTouristProfile(userId: string) {
  return withOnboardingFlag(await requireTourist(userId));
}

export async function updateMyTouristProfile(
  userId: string,
  input: TouristOnboardingUpdateInput,
) {
  return withTransaction(async (client) => {
    await setAuditActor(client, userId, "TOURIST");

    const existing = await lockTouristByUserId(client, userId);
    if (!existing) {
      throw new HttpError(404, "Perfil de turista no encontrado");
    }

    const updated = await updateTouristProfile(client, userId, input);
    return withOnboardingFlag(updated);
  });
}

export async function getAdminTourists(input: {
  countryCode?: string;
  onboardingComplete?: boolean;
  limit: number;
  offset: number;
}) {
  return listTourists(input);
}

export async function getAdminTourist(touristId: string) {
  const tourist = await getTouristAdminDetail(touristId);
  if (!tourist) {
    throw new HttpError(404, "Turista no encontrado");
  }

  return tourist;
}
