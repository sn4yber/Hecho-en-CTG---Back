import "server-only";

import { postgresErrorCode, setAuditActor, withTransaction } from "@/server/db";
import { HttpError } from "@/server/http/errors";
import { getBalanceForUpdate } from "@/server/repositories/pointRepository";
import { getProviderProfileByUserId } from "@/server/repositories/providerRepository";
import {
  createRedemptionIfAbsent,
  createReward,
  decrementStock,
  findRedemptionByIdempotencyKey,
  getRewardForUpdate,
  incrementStock,
  listAdminRedemptions,
  listAvailableRewards,
  listProviderRedemptions,
  listRewards,
  lockRedemption,
  setRedemptionStatus,
  updateReward,
} from "@/server/repositories/rewardRepository";
import { redeemPoints, reverseEvent } from "@/server/services/pointService";
import type {
  RedemptionCreateInput,
  RedemptionQueryInput,
  RedemptionReviewInput,
  RewardCreateInput,
  RewardQueryInput,
  RewardUpdateInput,
} from "@/shared/schemas/rewards";

const redeemKey = (redemptionId: string) =>
  `reward-redemption:${redemptionId}:redeem`;
const reversalKey = (redemptionId: string) =>
  `reward-redemption:${redemptionId}:reversal`;

async function requireProviderId(userId: string): Promise<string> {
  const provider = await getProviderProfileByUserId(userId);
  if (!provider) {
    throw new HttpError(404, "Perfil de prestador no encontrado");
  }

  return provider.id;
}

export async function getAvailableRewards() {
  return listAvailableRewards();
}

export async function getMyRedemptions(
  userId: string,
  query: RedemptionQueryInput,
) {
  const providerId = await requireProviderId(userId);
  return listProviderRedemptions(providerId, query);
}

export async function requestRedemption(
  userId: string,
  input: RedemptionCreateInput,
) {
  const providerId = await requireProviderId(userId);

  try {
    return await withTransaction(async (client) => {
      await setAuditActor(client, userId, "PROVIDER");

      const existing = await findRedemptionByIdempotencyKey(
        client,
        input.idempotencyKey,
      );
      if (existing) {
        if (existing.providerId !== providerId) {
          throw new HttpError(409, "Esa idempotencyKey ya fue usada");
        }
        return { redemption: existing, created: false };
      }

      const reward = await getRewardForUpdate(client, input.rewardId);
      if (!reward) {
        throw new HttpError(404, "Beneficio no encontrado");
      }
      if (!reward.active) {
        throw new HttpError(409, "El beneficio no está activo");
      }
      if (reward.rewardType === "FORMALIZATION_GRANT") {
        throw new HttpError(
          400,
          "El bono de formalización tiene su propio flujo",
        );
      }
      if (reward.stock !== null && reward.stock <= 0) {
        throw new HttpError(409, "El beneficio no tiene stock");
      }

      const balance = await getBalanceForUpdate(client, providerId);
      if (!balance || balance.balance < reward.pointsRequired) {
        throw new HttpError(409, "Saldo de puntos insuficiente");
      }

      const redemption = await createRedemptionIfAbsent(client, {
        providerId,
        rewardId: reward.id,
        pointsUsed: reward.pointsRequired,
        idempotencyKey: input.idempotencyKey,
        notes: input.notes ?? null,
      });

      if (!redemption) {
        const concurrent = await findRedemptionByIdempotencyKey(
          client,
          input.idempotencyKey,
        );
        if (concurrent && concurrent.providerId === providerId) {
          return { redemption: concurrent, created: false };
        }
        throw new HttpError(409, "No se pudo crear el canje");
      }

      if (reward.stock !== null) {
        await decrementStock(client, reward.id);
      }

      const redeem = await redeemPoints(client, {
        providerId,
        points: reward.pointsRequired,
        redemptionId: redemption.id,
        idempotencyKey: redeemKey(redemption.id),
        actorUserId: userId,
        metadata: {
          rewardId: reward.id,
          rewardCode: reward.code,
          rewardName: reward.name,
        },
      });

      if (redeem.status === "skipped") {
        throw new HttpError(409, "No se pudieron descontar los puntos");
      }

      return { redemption, created: true };
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (postgresErrorCode(error) === "23505") {
      throw new HttpError(409, "Esa idempotencyKey ya fue usada");
    }
    throw error;
  }
}

export async function cancelMyRedemption(
  userId: string,
  redemptionId: string,
) {
  return withTransaction(async (client) => {
    await setAuditActor(client, userId, "PROVIDER");

    const redemption = await lockRedemption(client, redemptionId);
    if (!redemption) {
      throw new HttpError(404, "Canje no encontrado");
    }
    if (redemption.providerUserId !== userId) {
      throw new HttpError(403, "No puedes cancelar ese canje");
    }
    if (
      redemption.status !== "REQUESTED" &&
      redemption.status !== "APPROVED"
    ) {
      throw new HttpError(409, "El canje ya no se puede cancelar");
    }

    const reversal = await reverseEvent(client, {
      originalIdempotencyKey: redeemKey(redemption.id),
      reversalIdempotencyKey: reversalKey(redemption.id),
      reason: "Canje cancelado por el prestador",
      actorUserId: userId,
    });

    if (reversal.status === "skipped") {
      throw new HttpError(409, "No se pudieron liberar los puntos del canje");
    }

    await incrementStock(client, redemption.rewardId);

    return setRedemptionStatus(client, {
      redemptionId: redemption.id,
      status: "CANCELLED",
      resolvedBy: userId,
      notes: "Cancelado por el prestador",
    });
  });
}

export async function reviewRedemption(
  adminUserId: string,
  redemptionId: string,
  input: RedemptionReviewInput,
) {
  return withTransaction(async (client) => {
    await setAuditActor(client, adminUserId, "ADMIN");

    const redemption = await lockRedemption(client, redemptionId);
    if (!redemption) {
      throw new HttpError(404, "Canje no encontrado");
    }

    const allowed =
      (redemption.status === "REQUESTED" &&
        (input.status === "APPROVED" || input.status === "REJECTED")) ||
      (redemption.status === "APPROVED" && input.status === "DELIVERED");

    if (!allowed) {
      throw new HttpError(
        409,
        `No se puede pasar el canje de ${redemption.status} a ${input.status}`,
      );
    }

    if (input.status === "REJECTED") {
      const reversal = await reverseEvent(client, {
        originalIdempotencyKey: redeemKey(redemption.id),
        reversalIdempotencyKey: reversalKey(redemption.id),
        reason: "Canje rechazado por administración",
        actorUserId: adminUserId,
      });

      if (reversal.status === "skipped") {
        throw new HttpError(409, "No se pudieron liberar los puntos del canje");
      }

      await incrementStock(client, redemption.rewardId);
    }

    return setRedemptionStatus(client, {
      redemptionId: redemption.id,
      status: input.status,
      resolvedBy: adminUserId,
      notes: input.notes ?? null,
    });
  });
}

export async function getAdminRewards(query: RewardQueryInput) {
  return listRewards(query);
}

export async function createAdminReward(
  adminUserId: string,
  input: RewardCreateInput,
) {
  try {
    return await withTransaction(async (client) => {
      await setAuditActor(client, adminUserId, "ADMIN");

      return createReward(client, {
        code: input.code,
        name: input.name,
        description: input.description ?? null,
        rewardType: input.rewardType,
        pointsRequired: input.pointsRequired,
        stock: input.stock ?? null,
        active: input.active,
      });
    });
  } catch (error) {
    if (postgresErrorCode(error) === "23505") {
      throw new HttpError(409, "Ya existe un beneficio con ese código");
    }
    throw error;
  }
}

export async function updateAdminReward(
  adminUserId: string,
  rewardId: string,
  input: RewardUpdateInput,
) {
  return withTransaction(async (client) => {
    await setAuditActor(client, adminUserId, "ADMIN");

    const existing = await getRewardForUpdate(client, rewardId);
    if (!existing) {
      throw new HttpError(404, "Beneficio no encontrado");
    }

    return updateReward(client, rewardId, input);
  });
}

export async function getAdminRedemptions(query: RedemptionQueryInput) {
  return listAdminRedemptions(query);
}
