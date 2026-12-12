import "server-only";

import { setAuditActor, withTransaction } from "@/server/db";
import { HttpError } from "@/server/http/errors";
import { getProviderProfileByUserId } from "@/server/repositories/providerRepository";
import {
  creditFormalizationFund,
  getFormalizationFund,
  getProviderLevelContext,
  setConfirmActive,
  setDeadlineStatus,
  setFormalizationStarted,
  setProviderLevel,
  type ProviderLevel,
  type ProviderLevelContext,
} from "@/server/repositories/providerLevelRepository";

function daysBetween(from: Date, to = new Date()): number {
  return Math.floor((to.getTime() - from.getTime()) / 86_400_000);
}

function computeLevel(context: ProviderLevelContext): ProviderLevel {
  if (context.formalizationStatus === "FORMALIZED") return "FORMALIZADO";

  const trainingComplete =
    context.trainingTotal > 0 &&
    context.trainingCompleted >= context.trainingTotal;

  if (!trainingComplete || !context.hasActiveSeal) return "RECONOCIDO";

  const daysActive = daysBetween(context.createdAt);
  const confirmedRecently =
    context.confirmActiveAt !== null &&
    daysBetween(context.confirmActiveAt) <= 90;

  if (
    daysActive >= 90 &&
    context.upheldComplaints === 0 &&
    confirmedRecently
  ) {
    return "CONFIABLE";
  }

  return "CAPACITADO";
}

async function evaluate(
  client: Parameters<typeof setProviderLevel>[0],
  providerId: string,
) {
  const context = await getProviderLevelContext(providerId, client);
  if (!context) {
    throw new HttpError(404, "Prestador no encontrado");
  }

  const level = computeLevel(context);
  await setProviderLevel(client, providerId, level);
  return { ...context, level };
}

export async function evaluateProviderLevel(providerId: string) {
  return withTransaction((client) => evaluate(client, providerId));
}

export async function getMyLevel(userId: string) {
  const provider = await getProviderProfileByUserId(userId);
  if (!provider) {
    throw new HttpError(404, "Perfil de prestador no encontrado");
  }

  const context = await getProviderLevelContext(provider.id);
  if (!context) {
    throw new HttpError(404, "Prestador no encontrado");
  }

  const level = computeLevel(context);
  const daysActive = daysBetween(context.createdAt);
  const trainingComplete =
    context.trainingTotal > 0 &&
    context.trainingCompleted >= context.trainingTotal;

  return {
    providerId: provider.id,
    level,
    context,
    nextRequirements: {
      trainingComplete,
      sealActive: context.hasActiveSeal,
      daysActive,
      needs90Days: daysActive < 90,
      confirmedRecently:
        context.confirmActiveAt !== null &&
        daysBetween(context.confirmActiveAt) <= 90,
      noUpheldComplaints: context.upheldComplaints === 0,
    },
  };
}

export async function confirmActive(userId: string) {
  const provider = await getProviderProfileByUserId(userId);
  if (!provider) {
    throw new HttpError(404, "Perfil de prestador no encontrado");
  }

  return withTransaction(async (client) => {
    await setAuditActor(client, userId, "PROVIDER");
    await setConfirmActive(client, provider.id);
    return evaluate(client, provider.id);
  });
}

export async function startFormalization(userId: string) {
  const provider = await getProviderProfileByUserId(userId);
  if (!provider) {
    throw new HttpError(404, "Perfil de prestador no encontrado");
  }

  return withTransaction(async (client) => {
    const context = await getProviderLevelContext(provider.id, client);
    if (!context) {
      throw new HttpError(404, "Prestador no encontrado");
    }
    if (context.providerType !== "STANDARD") {
      throw new HttpError(
        409,
        "Este tipo de prestador no usa la ruta estándar de formalización",
      );
    }
    if (computeLevel(context) !== "CONFIABLE") {
      throw new HttpError(
        409,
        "Debes alcanzar el nivel CONFIABLE para iniciar la formalización",
      );
    }

    await setAuditActor(client, userId, "PROVIDER");
    await setFormalizationStarted(client, provider.id);
    return evaluate(client, provider.id);
  });
}

export async function getFormalizationDeadline(userId: string) {
  const provider = await getProviderProfileByUserId(userId);
  if (!provider) {
    throw new HttpError(404, "Perfil de prestador no encontrado");
  }

  const context = await getProviderLevelContext(provider.id);
  if (!context) {
    throw new HttpError(404, "Prestador no encontrado");
  }

  const daysActive = daysBetween(context.createdAt);
  let status = "NORMAL";

  if (context.formalizationStatus === "FORMALIZED") {
    status = "FORMALIZED";
  } else if (context.providerType !== "STANDARD") {
    status = "NOT_APPLICABLE";
  } else if (context.step1Done) {
    status = "FORMALIZING";
  } else if (context.formalizationStartedAt) {
    const daysSinceStart = daysBetween(context.formalizationStartedAt);
    if (daysSinceStart > 60) status = "PAUSED_FOR_FORMALIZATION";
    else if (daysSinceStart <= 30) status = "GRACE_PERIOD";
    else if (daysActive < 180) status = "FROZEN";
    else status = "PAUSED_FOR_FORMALIZATION";
  } else if (daysActive < 90) {
    status = "NORMAL";
  } else if (daysActive < 120) {
    status = "INVITED_TO_FORMALIZE";
  } else if (daysActive < 180) {
    status = "FROZEN";
  } else {
    status = "PAUSED_FOR_FORMALIZATION";
  }

  await withTransaction(async (client) => {
    await setAuditActor(client, userId, "PROVIDER");
    await setDeadlineStatus(client, provider.id, status);
  });

  return {
    providerId: provider.id,
    providerType: context.providerType,
    daysActive,
    status,
    formalizationStartedAt: context.formalizationStartedAt,
    step1Done: context.step1Done,
    graceEndsAt: new Date(context.createdAt.getTime() + 120 * 86_400_000),
    freezeAt: new Date(context.createdAt.getTime() + 180 * 86_400_000),
  };
}

export async function getMyFormalizationFund(userId: string) {
  const provider = await getProviderProfileByUserId(userId);
  if (!provider) {
    throw new HttpError(404, "Perfil de prestador no encontrado");
  }

  return { providerId: provider.id, ...(await getFormalizationFund(provider.id)) };
}

export async function creditBookingFormalizationFund(input: {
  providerId: string;
  bookingId: string;
  amountCop: number;
  note: string;
}) {
  return withTransaction((client) =>
    creditFormalizationFund(client, input),
  );
}
