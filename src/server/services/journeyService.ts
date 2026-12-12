import "server-only";

import { postgresErrorCode, setAuditActor, withTransaction } from "@/server/db";
import { HttpError } from "@/server/http/errors";
import {
  createRntRecord,
  createVerificationEvent,
  getJourney,
  getJourneyFunnel,
  getJourneyState,
  getLatestRntRecord,
  insertJourneyEvent,
  listJourneyEvents,
  listRntRecords,
  lockRntRecord,
  markRntStepDone,
  setRntDocument,
  updateRntStatus,
  upsertJourney,
  type JourneyStage,
  type JourneyState,
} from "@/server/repositories/journeyRepository";
import { createDocument } from "@/server/repositories/documentRepository";
import { setProviderLevel } from "@/server/repositories/providerLevelRepository";
import { listProviderFormalization } from "@/server/repositories/formalizationRepository";
import { getBalance } from "@/server/repositories/pointRepository";
import {
  getHostByUserId,
  getProviderProfileById,
  getProviderProfileByUserId,
  type ProviderProfile,
} from "@/server/repositories/providerRepository";
import type {
  RntQueryInput,
  RntUploadInput,
  RntVerifyInput,
} from "@/shared/schemas/formalization";

const stageLabels: Record<JourneyStage, string> = {
  RECOGNIZED: "Reconocido",
  ACTIVE: "Activo",
  AWARE: "Consciente",
  PREPARING: "En preparación",
  RNT_UPLOADED: "RNT cargado",
  FORMALIZED: "Formalizado",
  SUCCESS_CASE: "Caso de éxito",
};

const actionLabels: Record<string, string> = {
  GET_FIRST_SALE: "Consigue tu primera venta",
  START_CIIU: "Revisa tu código CIIU",
  START_CAMARA: "Regístrate en Cámara de Comercio",
  UPLOAD_RNT: "Sube tu RNT y tus datos",
  WAIT_VERIFICATION: "Espera la verificación",
  ACTIVATE_BENEFITS: "Activa tus beneficios",
  SHARE_STORY: "Comparte tu caso de éxito",
  FIX_RNT: "Corrige los datos de tu RNT",
  RENEW_RNT: "Renueva tu RNT",
};

function computeStage(state: JourneyState): {
  stage: JourneyStage;
  nextActionCode: string;
} {
  if (state.successCasePublished) {
    return { stage: "SUCCESS_CASE", nextActionCode: "SHARE_STORY" };
  }
  if (state.rntStatus === "ACTIVE") {
    return { stage: "FORMALIZED", nextActionCode: "ACTIVATE_BENEFITS" };
  }
  if (state.rntStatus === "IN_PROCESS") {
    return { stage: "RNT_UPLOADED", nextActionCode: "WAIT_VERIFICATION" };
  }
  if (state.rntStatus === "REJECTED") {
    return { stage: "PREPARING", nextActionCode: "FIX_RNT" };
  }
  if (state.rntStatus === "EXPIRED" || state.rntStatus === "SUSPENDED") {
    return { stage: "PREPARING", nextActionCode: "RENEW_RNT" };
  }
  if (
    state.camaraStatus === "IN_PROGRESS" ||
    state.camaraStatus === "DONE" ||
    state.rntStepStatus === "IN_PROGRESS" ||
    state.rntStepStatus === "DONE"
  ) {
    return { stage: "PREPARING", nextActionCode: "UPLOAD_RNT" };
  }
  if (state.ciiuStatus === "IN_PROGRESS" || state.ciiuStatus === "DONE") {
    return { stage: "AWARE", nextActionCode: "START_CAMARA" };
  }
  if (state.completedBookings > 0 || state.points > 0) {
    return { stage: "ACTIVE", nextActionCode: "START_CIIU" };
  }
  return { stage: "RECOGNIZED", nextActionCode: "GET_FIRST_SALE" };
}

export async function syncJourney(
  client: Parameters<typeof upsertJourney>[0],
  providerId: string,
  actorUserId: string | null = null,
) {
  const state = await getJourneyState(providerId, client);
  if (!state) {
    throw new HttpError(404, "Prestador no encontrado");
  }

  const { stage, nextActionCode } = computeStage(state);
  const journey = await upsertJourney(client, {
    providerId,
    stage,
    nextActionCode,
  });

  if (state.currentStage !== stage) {
    await insertJourneyEvent(client, {
      providerId,
      eventType: "STAGE_CHANGED",
      fromStage: state.currentStage,
      toStage: stage,
      actorUserId,
      metadata: { nextActionCode },
    });
  }

  return journey;
}

async function buildJourney(provider: ProviderProfile) {
  const [journey, events, steps, rnt, balance] = await Promise.all([
    getJourney(provider.id),
    listJourneyEvents(provider.id, 20),
    listProviderFormalization(provider.id),
    getLatestRntRecord(provider.id),
    getBalance(provider.id),
  ]);

  const completed = steps.filter((step) => step.status === "DONE").length;
  const nextActionCode = journey?.nextActionCode ?? "GET_FIRST_SALE";

  return {
    providerId: provider.id,
    businessName: provider.businessName,
    stage: journey?.stage ?? "RECOGNIZED",
    stageLabel: stageLabels[journey?.stage ?? "RECOGNIZED"],
    enteredAt: journey?.enteredAt ?? null,
    nextAction: {
      code: nextActionCode,
      label: actionLabels[nextActionCode] ?? "Sin acción pendiente",
    },
    formalizationStatus: provider.formalizationStatus,
    rnt,
    steps,
    progress: { completed, total: steps.length },
    points: {
      balance: balance?.balance ?? 0,
      lifetimeEarned: balance?.lifetimeEarned ?? 0,
    },
    timeline: events,
  };
}

export async function getMyJourney(userId: string) {
  const provider = await getProviderProfileByUserId(userId);
  if (!provider) {
    throw new HttpError(404, "Perfil de prestador no encontrado");
  }

  await withTransaction((client) => syncJourney(client, provider.id, userId));

  return buildJourney(provider);
}

export async function getHostProviderJourney(
  hostUserId: string,
  providerId: string,
) {
  const host = await getHostByUserId(hostUserId);
  if (!host) {
    throw new HttpError(404, "Perfil de anfitrión no encontrado");
  }

  const provider = await getProviderProfileById(providerId);
  if (!provider) {
    throw new HttpError(404, "Prestador no encontrado");
  }
  if (provider.host.id !== host.id) {
    throw new HttpError(403, "No administras ese prestador");
  }

  await withTransaction((client) => syncJourney(client, provider.id, hostUserId));

  return buildJourney(provider);
}

export async function uploadRnt(userId: string, input: RntUploadInput) {
  const provider = await getProviderProfileByUserId(userId);
  if (!provider) {
    throw new HttpError(404, "Perfil de prestador no encontrado");
  }

  try {
    return await withTransaction(async (client) => {
      await setAuditActor(client, userId, "PROVIDER");

      let rnt = await createRntRecord(client, {
        providerId: provider.id,
        rntNumber: input.rntNumber ?? null,
        registrationDate: input.registrationDate ?? null,
        expirationDate: input.expirationDate ?? null,
        notes: input.notes ?? null,
      });

      let documentId: string | null = null;

      if (input.document) {
        documentId = await createDocument(client, {
          ownerUserId: userId,
          entityType: "RNT_RECORD",
          entityId: rnt.id,
          storageKey: input.document.storageKey,
          fileName: input.document.fileName ?? null,
          mimeType: input.document.mimeType ?? null,
          sizeBytes: input.document.sizeBytes ?? null,
        });
        await setRntDocument(client, rnt.id, documentId);
        rnt = { ...rnt, documentId };
      }

      await createVerificationEvent(client, {
        entityType: "RNT_RECORD",
        entityId: rnt.id,
        eventType: "RNT_UPLOAD",
        status: "PENDING",
        documentId,
        verifiedBy: null,
        notes: input.notes ?? null,
      });

      const journey = await syncJourney(client, provider.id, userId);

      return { rnt, journey };
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (postgresErrorCode(error) === "23505") {
      throw new HttpError(409, "Ya existe un RNT con ese número");
    }
    throw error;
  }
}

export async function verifyRnt(
  adminUserId: string,
  rntId: string,
  input: RntVerifyInput,
) {
  return withTransaction(async (client) => {
    await setAuditActor(client, adminUserId, "ADMIN");

    const existing = await lockRntRecord(client, rntId);
    if (!existing) {
      throw new HttpError(404, "Registro RNT no encontrado");
    }

    const rnt = await updateRntStatus(client, {
      rntId,
      status: input.status,
      verifiedBy: adminUserId,
      notes: input.notes ?? null,
    });

    const verificationStatus =
      input.status === "ACTIVE"
        ? "APPROVED"
        : input.status === "REJECTED"
          ? "REJECTED"
          : "PENDING";

    await createVerificationEvent(client, {
      entityType: "RNT_RECORD",
      entityId: rnt.id,
      eventType: "RNT_VERIFICATION",
      status: verificationStatus,
      documentId: existing.documentId,
      verifiedBy: adminUserId,
      notes: input.notes ?? null,
    });

    if (input.status === "ACTIVE") {
      await markRntStepDone(client, rnt.providerId);
      await setProviderLevel(client, rnt.providerId, "FORMALIZADO");
    }

    const journey = await syncJourney(client, rnt.providerId, adminUserId);

    return { rnt, journey };
  });
}

export async function getRntList(query: RntQueryInput) {
  return listRntRecords(query);
}

export async function getFormalizationFunnel() {
  const funnel = await getJourneyFunnel();
  const total = Object.values(funnel).reduce((sum, value) => sum + value, 0);

  return {
    total,
    funnel,
    conversionRate:
      total > 0 ? Math.round((funnel.FORMALIZED / total) * 100) : 0,
  };
}
