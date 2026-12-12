import "server-only";

import { postgresErrorCode, setAuditActor, withTransaction } from "@/server/db";
import { HttpError } from "@/server/http/errors";
import { createDocument } from "@/server/repositories/documentRepository";
import {
  addBudgetCommitment,
  createGrantRequest,
  createProgramBudget,
  findBudgetForGrant,
  getGrantById,
  getGrantByProvider,
  getGrantDocuments,
  getGrantEligibilityInput,
  getGrantSettings,
  insertBudgetMovement,
  insertGrantEvent,
  listGrantEvents,
  listGrants,
  listProgramBudgets,
  lockGrant,
  lockGrantForProvider,
  payBudgetCommitment,
  releaseBudgetCommitment,
  resubmitGrantRequest,
  setGrantStatus,
  updateGrantSettings,
  updateProgramBudget,
  type FormalizationGrant,
  type GrantEligibilityInput,
  type GrantSettings,
  type GrantStatus,
} from "@/server/repositories/grantRepository";
import { getProviderProfileByUserId } from "@/server/repositories/providerRepository";
import { redeemPoints, reverseEvent } from "@/server/services/pointService";
import type {
  GrantQueryInput,
  GrantRequestInput,
  GrantSettingsInput,
  GrantTransitionInput,
  ProgramBudgetCreateInput,
  ProgramBudgetUpdateInput,
} from "@/shared/schemas/grants";

const redeemKey = (grantId: string) => `formalization-grant:${grantId}:redeem`;
const reversalKey = (grantId: string) =>
  `formalization-grant:${grantId}:reversal`;

const activeStatuses: GrantStatus[] = [
  "SUBMITTED",
  "UNDER_REVIEW",
  "APPROVED",
  "PAID",
  "CLOSED",
];

async function requireProvider(userId: string) {
  const provider = await getProviderProfileByUserId(userId);
  if (!provider) {
    throw new HttpError(404, "Perfil de prestador no encontrado");
  }

  return provider;
}

function assessEligibility(
  input: GrantEligibilityInput,
  settings: GrantSettings,
) {
  const daysActive = Math.floor(
    (Date.now() - new Date(input.createdAt).getTime()) / 86_400_000,
  );
  const reasons: string[] = [];

  if (input.formalizationStatus === "FORMALIZED") {
    reasons.push("Ya estás formalizado; el bono es para la primera formalización");
  }
  if (input.completedBookings < settings.minCompletedBookings) {
    reasons.push(
      `Necesitas ${settings.minCompletedBookings} servicios completados y llevas ${input.completedBookings}`,
    );
  }
  if (input.pointsBalance < settings.pointsRequired) {
    reasons.push(
      `Necesitas ${settings.pointsRequired} puntos y tienes ${input.pointsBalance}`,
    );
  }
  if (daysActive < settings.minDaysActive) {
    reasons.push(
      `Necesitas ${settings.minDaysActive} días en la plataforma y llevas ${daysActive}`,
    );
  }
  if (
    settings.requiresTraining &&
    input.trainingCompleted < input.trainingTotal
  ) {
    reasons.push(
      `Completa la capacitación (${input.trainingCompleted}/${input.trainingTotal})`,
    );
  }

  return {
    eligible: reasons.length === 0,
    reasons,
    criteria: {
      formalizationStatus: input.formalizationStatus,
      completedBookings: input.completedBookings,
      requiredCompletedBookings: settings.minCompletedBookings,
      pointsBalance: input.pointsBalance,
      requiredPoints: settings.pointsRequired,
      daysActive,
      requiredDaysActive: settings.minDaysActive,
      training: {
        required: settings.requiresTraining,
        completed: input.trainingCompleted,
        total: input.trainingTotal,
      },
    },
  };
}

async function loadEligibility(providerId: string, settings: GrantSettings) {
  const input = await getGrantEligibilityInput(providerId);
  if (!input) {
    throw new HttpError(404, "Prestador no encontrado");
  }

  return assessEligibility(input, settings);
}

async function grantDetail(grant: FormalizationGrant) {
  const [events, documents] = await Promise.all([
    listGrantEvents(grant.id),
    getGrantDocuments(grant.id),
  ]);

  return { ...grant, events, documents };
}

export async function getMyGrant(userId: string) {
  const provider = await requireProvider(userId);
  const settings = await getGrantSettings();
  const eligibility = await loadEligibility(provider.id, settings);
  const grant = await getGrantByProvider(provider.id);

  return {
    providerId: provider.id,
    settings,
    eligibility,
    grant: grant ? await grantDetail(grant) : null,
  };
}

export async function requestMyGrant(
  userId: string,
  input: GrantRequestInput,
) {
  const provider = await requireProvider(userId);
  const settings = await getGrantSettings();
  const eligibility = await loadEligibility(provider.id, settings);

  if (!eligibility.eligible) {
    throw new HttpError(
      409,
      `Aún no cumples los requisitos: ${eligibility.reasons.join("; ")}`,
    );
  }

  try {
    const grant = await withTransaction(async (client) => {
      await setAuditActor(client, userId, "PROVIDER");

      const existing = await lockGrantForProvider(client, provider.id);
      let saved: FormalizationGrant;
      let eventType = "GRANT_SUBMITTED";

      if (
        existing &&
        activeStatuses.includes(existing.status)
      ) {
        throw new HttpError(
          409,
          `Ya tienes una solicitud de bono en estado ${existing.status}`,
        );
      }

      if (existing) {
        saved = await resubmitGrantRequest(client, existing.id, {
          pointsUsed: settings.pointsRequired,
          amountCop: settings.amountCop,
        });
        eventType = "GRANT_RESUBMITTED";
      } else {
        saved = await createGrantRequest(client, {
          providerId: provider.id,
          pointsUsed: settings.pointsRequired,
          amountCop: settings.amountCop,
        });
      }

      for (const document of input.documents ?? []) {
        await createDocument(client, {
          ownerUserId: userId,
          entityType: "FORMALIZATION_GRANT",
          entityId: saved.id,
          storageKey: document.storageKey,
          fileName: document.fileName ?? null,
          mimeType: document.mimeType ?? null,
          sizeBytes: document.sizeBytes ?? null,
        });
      }

      await insertGrantEvent(client, {
        grantId: saved.id,
        eventType,
        fromStatus: existing?.status ?? null,
        toStatus: "SUBMITTED",
        actorUserId: userId,
        reason: input.notes ?? null,
        metadata: {
          pointsUsed: saved.pointsUsed,
          amountCop: saved.amountCop,
          documentCount: input.documents?.length ?? 0,
        },
      });

      return saved;
    });

    return grantDetail(grant);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (postgresErrorCode(error) === "23505") {
      throw new HttpError(409, "Ya existe una solicitud de bono vigente");
    }
    throw error;
  }
}

export async function cancelMyGrant(userId: string) {
  const provider = await requireProvider(userId);

  const grant = await withTransaction(async (client) => {
    await setAuditActor(client, userId, "PROVIDER");

    const existing = await lockGrantForProvider(client, provider.id);
    if (!existing) {
      throw new HttpError(404, "No tienes una solicitud de bono");
    }
    if (!["SUBMITTED", "UNDER_REVIEW", "APPROVED"].includes(existing.status)) {
      throw new HttpError(
        409,
        `No puedes cancelar una solicitud en estado ${existing.status}`,
      );
    }

    if (existing.status === "APPROVED") {
      await releaseApprovedGrant(client, existing, userId, "Solicitud cancelada");
    }

    const updated = await setGrantStatus(client, {
      grantId: existing.id,
      status: "CANCELLED",
      actorUserId: userId,
      notes: "Cancelada por el prestador",
    });

    await insertGrantEvent(client, {
      grantId: existing.id,
      eventType: "GRANT_CANCELLED",
      fromStatus: existing.status,
      toStatus: "CANCELLED",
      actorUserId: userId,
      reason: "Cancelada por el prestador",
    });

    return updated;
  });

  return grantDetail(grant);
}

async function releaseApprovedGrant(
  client: Parameters<typeof lockGrant>[0],
  grant: FormalizationGrant,
  actorUserId: string,
  reason: string,
) {
  const reversal = await reverseEvent(client, {
    originalIdempotencyKey: redeemKey(grant.id),
    reversalIdempotencyKey: reversalKey(grant.id),
    reason,
    actorUserId,
  });

  if (reversal.status === "skipped") {
    throw new HttpError(
      409,
      "No se pudieron liberar los puntos del bono",
    );
  }

  if (grant.programBudgetId) {
    await releaseBudgetCommitment(
      client,
      grant.programBudgetId,
      grant.amountCop,
    );
    await insertBudgetMovement(client, {
      budgetId: grant.programBudgetId,
      grantId: grant.id,
      movementType: "RELEASE",
      amountCop: grant.amountCop,
      actorUserId,
      note: reason,
    });
  }
}

function allowedTransition(
  from: GrantStatus,
  to: GrantStatus,
): boolean {
  if (to === "UNDER_REVIEW") return from === "SUBMITTED";
  if (to === "APPROVED") return from === "SUBMITTED" || from === "UNDER_REVIEW";
  if (to === "REJECTED") {
    return from === "SUBMITTED" || from === "UNDER_REVIEW" || from === "APPROVED";
  }
  if (to === "PAID") return from === "APPROVED";
  if (to === "CLOSED") return from === "PAID";
  return false;
}

export async function transitionGrant(
  adminUserId: string,
  grantId: string,
  input: GrantTransitionInput,
) {
  const updated = await withTransaction(async (client) => {
    await setAuditActor(client, adminUserId, "ADMIN");

    const grant = await lockGrant(client, grantId);
    if (!grant) {
      throw new HttpError(404, "Solicitud de bono no encontrada");
    }
    if (!allowedTransition(grant.status, input.status)) {
      throw new HttpError(
        409,
        `No se puede pasar la solicitud de ${grant.status} a ${input.status}`,
      );
    }

    let budgetId = grant.programBudgetId;

    if (input.status === "APPROVED") {
      if (grant.amountCop <= 0) {
        throw new HttpError(
          409,
          "El monto del bono no está configurado",
        );
      }

      const settings = await getGrantSettings();
      const eligibility = await loadEligibility(grant.providerId, settings);
      if (!eligibility.eligible) {
        throw new HttpError(
          409,
          `El prestador ya no cumple los requisitos: ${eligibility.reasons.join("; ")}`,
        );
      }

      const budget = await findBudgetForGrant(
        client,
        grant.amountCop,
        input.budgetId ?? null,
      );
      if (!budget) {
        throw new HttpError(409, "No hay presupuesto disponible para el bono");
      }
      budgetId = budget.id;

      const redeem = await redeemPoints(client, {
        providerId: grant.providerId,
        points: grant.pointsUsed,
        redemptionId: grant.id,
        idempotencyKey: redeemKey(grant.id),
        referenceType: "FORMALIZATION_GRANT",
        aggregateType: "FORMALIZATION_GRANT",
        actorUserId: adminUserId,
        metadata: {
          grantId: grant.id,
          budgetId: budget.id,
          amountCop: grant.amountCop,
        },
      });

      if (redeem.status === "skipped") {
        throw new HttpError(
          409,
          "El prestador no tiene puntos suficientes para el bono",
        );
      }

      await addBudgetCommitment(client, budget.id, grant.amountCop);
      await insertBudgetMovement(client, {
        budgetId: budget.id,
        grantId: grant.id,
        movementType: "RESERVE",
        amountCop: grant.amountCop,
        actorUserId: adminUserId,
        note: "Bono aprobado",
      });
    }

    if (input.status === "REJECTED" && grant.status === "APPROVED") {
      await releaseApprovedGrant(
        client,
        grant,
        adminUserId,
        "Solicitud rechazada",
      );
      budgetId = null;
    }

    if (input.status === "PAID") {
      if (!budgetId) {
        throw new HttpError(409, "La solicitud no tiene presupuesto asignado");
      }
      await payBudgetCommitment(client, budgetId, grant.amountCop);
      await insertBudgetMovement(client, {
        budgetId,
        grantId: grant.id,
        movementType: "PAY",
        amountCop: grant.amountCop,
        actorUserId: adminUserId,
        note: input.notes ?? "Bono pagado",
      });
    }

    const updatedGrant = await setGrantStatus(client, {
      grantId: grant.id,
      status: input.status,
      actorUserId: adminUserId,
      notes: input.notes ?? null,
      budgetId,
    });

    await insertGrantEvent(client, {
      grantId: grant.id,
      eventType: `GRANT_${input.status}`,
      fromStatus: grant.status,
      toStatus: input.status,
      actorUserId: adminUserId,
      reason: input.notes ?? null,
      metadata: { budgetId },
    });

    return updatedGrant;
  });

  return grantDetail(updated);
}

export async function getAdminGrants(query: GrantQueryInput) {
  return listGrants(query);
}

export async function getAdminGrant(grantId: string) {
  const grant = await getGrantById(grantId);
  if (!grant) {
    throw new HttpError(404, "Solicitud de bono no encontrada");
  }

  return grantDetail(grant);
}

export async function getGrantSettingsForAdmin() {
  return getGrantSettings();
}

export async function updateGrantSettingsForAdmin(
  adminUserId: string,
  input: GrantSettingsInput,
) {
  return withTransaction(async (client) => {
    await setAuditActor(client, adminUserId, "ADMIN");

    return updateGrantSettings(
      client,
      {
        pointsRequired: input.pointsRequired,
        minCompletedBookings: input.minCompletedBookings,
        minDaysActive: input.minDaysActive,
        amountCop: input.amountCop,
        requiresTraining: input.requiresTraining,
      },
      adminUserId,
    );
  });
}

export async function getBudgets() {
  return listProgramBudgets();
}

export async function createBudget(
  adminUserId: string,
  input: ProgramBudgetCreateInput,
) {
  try {
    return await withTransaction(async (client) => {
      await setAuditActor(client, adminUserId, "ADMIN");

      return createProgramBudget(client, input);
    });
  } catch (error) {
    if (postgresErrorCode(error) === "23505") {
      throw new HttpError(409, "Ya existe un presupuesto con ese código");
    }
    throw error;
  }
}

export async function updateBudget(
  adminUserId: string,
  budgetId: string,
  input: ProgramBudgetUpdateInput,
) {
  try {
    return await withTransaction(async (client) => {
      await setAuditActor(client, adminUserId, "ADMIN");

      return updateProgramBudget(client, budgetId, input);
    });
  } catch (error) {
    if (postgresErrorCode(error) === "23514") {
      throw new HttpError(
        409,
        "El presupuesto no puede ser menor a lo comprometido y pagado",
      );
    }
    throw error;
  }
}
