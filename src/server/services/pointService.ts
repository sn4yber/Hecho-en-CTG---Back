import "server-only";

import type { PoolClient } from "pg";

import { postgresErrorCode, setAuditActor, withTransaction } from "@/server/db";
import { HttpError } from "@/server/http/errors";
import {
  applyBalanceChange,
  countEventTransactionsSince,
  createDomainEventIfAbsent,
  createPointRule,
  deactivateActiveRules,
  findActiveRule,
  findPointRuleById,
  findReversalOf,
  findTransactionByIdempotencyKey,
  getBalance,
  getBalanceForUpdate,
  getLevelForPoints,
  getLevelForPointsRead,
  getNextLevel,
  getNextRuleVersion,
  insertPointTransactionIfAbsent,
  listPointRules,
  listTransactions,
  markDomainEventProcessed,
  setBalanceLevel,
  setPointRuleActive,
  type PointRule,
  type PointTransaction,
} from "@/server/repositories/pointRepository";
import { getProviderProfileByUserId } from "@/server/repositories/providerRepository";
import type {
  PointRuleActiveInput,
  PointRuleCreateInput,
  PointRuleQueryInput,
  PointTransactionsQueryInput,
} from "@/shared/schemas/points";

export interface AwardEventInput {
  eventType: string;
  providerId: string;
  referenceType: string;
  referenceId: string;
  idempotencyKey: string;
  payload?: Record<string, unknown>;
  actorUserId?: string | null;
  pointsOverride?: number;
}

export type AwardEventResult =
  | {
      status: "awarded";
      transaction: PointTransaction;
      balance: number;
    }
  | {
      status: "duplicate";
      transaction: PointTransaction;
      balance: number;
    }
  | { status: "skipped"; reason: string };

export interface ReverseEventInput {
  originalIdempotencyKey: string;
  reversalIdempotencyKey: string;
  reason: string;
  actorUserId?: string | null;
}

export type ReverseEventResult =
  | { status: "reversed"; transaction: PointTransaction; balance: number }
  | { status: "duplicate"; transaction: PointTransaction; balance: number }
  | { status: "skipped"; reason: string };

function conditionsMet(
  conditions: Record<string, unknown>,
  payload: Record<string, unknown>,
): boolean {
  if (conditions.requiresActiveSeal === true && payload.activeSeal !== true) {
    return false;
  }
  if (
    conditions.requiresTouristConfirmation === true &&
    payload.touristConfirmed !== true
  ) {
    return false;
  }
  if (
    typeof conditions.requiresBookingStatus === "string" &&
    payload.bookingStatus !== conditions.requiresBookingStatus
  ) {
    return false;
  }
  if (
    typeof conditions.minAmountCop === "number" &&
    Number(payload.amountCop ?? 0) < conditions.minAmountCop
  ) {
    return false;
  }

  return true;
}

export async function awardEvent(
  client: PoolClient,
  input: AwardEventInput,
): Promise<AwardEventResult> {
  const existing = await findTransactionByIdempotencyKey(
    client,
    input.idempotencyKey,
  );
  if (existing) {
    const balance = await getBalance(existing.providerId);
    return {
      status: "duplicate",
      transaction: existing,
      balance: balance?.balance ?? 0,
    };
  }

  const rule = await findActiveRule(client, input.eventType);
  if (!rule) {
    return { status: "skipped", reason: "no_active_rule" };
  }

  const perDay = Number(rule.limits.perDay ?? 0);
  if (
    perDay > 0 &&
    (await countEventTransactionsSince(client, {
      providerId: input.providerId,
      eventType: input.eventType,
      interval: "1 day",
    })) >= perDay
  ) {
    return { status: "skipped", reason: "limit_per_day" };
  }

  const perMonth = Number(rule.limits.perMonth ?? 0);
  if (
    perMonth > 0 &&
    (await countEventTransactionsSince(client, {
      providerId: input.providerId,
      eventType: input.eventType,
      interval: "30 days",
    })) >= perMonth
  ) {
    return { status: "skipped", reason: "limit_per_month" };
  }

  const payload = input.payload ?? {};
  if (!conditionsMet(rule.conditions, payload)) {
    return { status: "skipped", reason: "conditions_not_met" };
  }

  const points = input.pointsOverride ?? rule.points;
  if (points <= 0) {
    return { status: "skipped", reason: "no_points" };
  }

  const eventId = await createDomainEventIfAbsent(client, {
    eventType: input.eventType,
    aggregateType: input.referenceType,
    aggregateId: input.referenceId,
    providerId: input.providerId,
    payload,
    idempotencyKey: input.idempotencyKey,
  });

  if (!eventId) {
    const duplicate = await findTransactionByIdempotencyKey(
      client,
      input.idempotencyKey,
    );
    if (duplicate) {
      const balance = await getBalance(duplicate.providerId);
      return {
        status: "duplicate",
        transaction: duplicate,
        balance: balance?.balance ?? 0,
      };
    }
    return { status: "skipped", reason: "duplicate_event" };
  }

  const transaction = await insertPointTransactionIfAbsent(client, {
    providerId: input.providerId,
    eventType: input.eventType,
    movementType: "EARN",
    points: points,
    referenceType: input.referenceType,
    referenceId: input.referenceId,
    idempotencyKey: input.idempotencyKey,
    ruleId: rule.id,
    ruleVersion: rule.version,
    domainEventId: eventId,
    reversalOfId: null,
    metadata: { ruleVersion: rule.version },
    createdBy: input.actorUserId ?? null,
  });

  if (!transaction) {
    return { status: "skipped", reason: "duplicate_transaction" };
  }

  const balance = await applyBalanceChange(client, {
    providerId: input.providerId,
    balanceDelta: points,
    lifetimeEarnedDelta: points,
    lifetimeRedeemedDelta: 0,
  });

  const level = await getLevelForPoints(client, balance.lifetimeEarned);
  await setBalanceLevel(client, input.providerId, level?.id ?? null);

  await markDomainEventProcessed(client, eventId);

  return { status: "awarded", transaction, balance: balance.balance };
}

export async function reverseEvent(
  client: PoolClient,
  input: ReverseEventInput,
): Promise<ReverseEventResult> {
  const original = await findTransactionByIdempotencyKey(
    client,
    input.originalIdempotencyKey,
  );
  if (!original) {
    return { status: "skipped", reason: "original_not_found" };
  }

  const existingReversal = await findReversalOf(client, original.id);
  if (existingReversal) {
    const balance = await getBalance(original.providerId);
    return {
      status: "duplicate",
      transaction: existingReversal,
      balance: balance?.balance ?? 0,
    };
  }

  if (original.movementType !== "EARN" && original.movementType !== "REDEEM") {
    return { status: "skipped", reason: "unsupported_reversal" };
  }

  const currentBalance = await getBalanceForUpdate(client, original.providerId);
  if (!currentBalance) {
    return { status: "skipped", reason: "balance_not_found" };
  }
  if (
    original.movementType === "EARN" &&
    currentBalance.balance < original.points
  ) {
    return { status: "skipped", reason: "insufficient_balance" };
  }
  if (
    original.movementType === "REDEEM" &&
    currentBalance.lifetimeRedeemed < -original.points
  ) {
    return { status: "skipped", reason: "invalid_redeemed_total" };
  }

  const eventId = await createDomainEventIfAbsent(client, {
    eventType: original.eventType,
    aggregateType: "POINT_REVERSAL",
    aggregateId: original.id,
    providerId: original.providerId,
    payload: { reason: input.reason, originalTransactionId: original.id },
    idempotencyKey: input.reversalIdempotencyKey,
  });

  if (!eventId) {
    const duplicate = await findReversalOf(client, original.id);
    if (duplicate) {
      const balance = await getBalance(original.providerId);
      return {
        status: "duplicate",
        transaction: duplicate,
        balance: balance?.balance ?? 0,
      };
    }
    return { status: "skipped", reason: "duplicate_event" };
  }

  const transaction = await insertPointTransactionIfAbsent(client, {
    providerId: original.providerId,
    eventType: original.eventType,
    movementType: "REVERSAL",
    points: -original.points,
    referenceType: original.referenceType,
    referenceId: original.referenceId,
    idempotencyKey: input.reversalIdempotencyKey,
    ruleId: original.ruleId,
    ruleVersion: original.ruleVersion,
    domainEventId: eventId,
    reversalOfId: original.id,
    metadata: { reason: input.reason, originalTransactionId: original.id },
    createdBy: input.actorUserId ?? null,
  });

  if (!transaction) {
    return { status: "skipped", reason: "duplicate_transaction" };
  }

  const balance = await applyBalanceChange(client, {
    providerId: original.providerId,
    balanceDelta: -original.points,
    lifetimeEarnedDelta:
      original.movementType === "EARN" ? -original.points : 0,
    lifetimeRedeemedDelta:
      original.movementType === "REDEEM" ? original.points : 0,
  });

  const level = await getLevelForPoints(client, balance.lifetimeEarned);
  await setBalanceLevel(client, original.providerId, level?.id ?? null);

  await markDomainEventProcessed(client, eventId);

  return { status: "reversed", transaction, balance: balance.balance };
}

export interface RedeemPointsInput {
  providerId: string;
  points: number;
  redemptionId: string;
  idempotencyKey: string;
  actorUserId: string;
  referenceType?: string;
  aggregateType?: string;
  metadata?: Record<string, unknown>;
}

export type RedeemPointsResult =
  | { status: "redeemed"; transaction: PointTransaction; balance: number }
  | { status: "duplicate"; transaction: PointTransaction; balance: number }
  | { status: "skipped"; reason: string };

export async function redeemPoints(
  client: PoolClient,
  input: RedeemPointsInput,
): Promise<RedeemPointsResult> {
  const existing = await findTransactionByIdempotencyKey(
    client,
    input.idempotencyKey,
  );
  if (existing) {
    const balance = await getBalance(existing.providerId);
    return {
      status: "duplicate",
      transaction: existing,
      balance: balance?.balance ?? 0,
    };
  }

  const currentBalance = await getBalanceForUpdate(client, input.providerId);
  if (!currentBalance || currentBalance.balance < input.points) {
    return { status: "skipped", reason: "insufficient_balance" };
  }

  const metadata = input.metadata ?? {};
  const eventId = await createDomainEventIfAbsent(client, {
    eventType: "REWARD_REDEEMED",
    aggregateType: input.aggregateType ?? "REWARD_REDEMPTION",
    aggregateId: input.redemptionId,
    providerId: input.providerId,
    payload: { points: input.points, ...metadata },
    idempotencyKey: input.idempotencyKey,
  });

  if (!eventId) {
    const duplicate = await findTransactionByIdempotencyKey(
      client,
      input.idempotencyKey,
    );
    if (duplicate) {
      const balance = await getBalance(duplicate.providerId);
      return {
        status: "duplicate",
        transaction: duplicate,
        balance: balance?.balance ?? 0,
      };
    }
    return { status: "skipped", reason: "duplicate_event" };
  }

  const transaction = await insertPointTransactionIfAbsent(client, {
    providerId: input.providerId,
    eventType: "REWARD_REDEEMED",
    movementType: "REDEEM",
    points: -input.points,
    referenceType: input.referenceType ?? "REWARD_REDEMPTION",
    referenceId: input.redemptionId,
    idempotencyKey: input.idempotencyKey,
    ruleId: null,
    ruleVersion: null,
    domainEventId: eventId,
    reversalOfId: null,
    metadata,
    createdBy: input.actorUserId,
  });

  if (!transaction) {
    return { status: "skipped", reason: "duplicate_transaction" };
  }

  const balance = await applyBalanceChange(client, {
    providerId: input.providerId,
    balanceDelta: -input.points,
    lifetimeEarnedDelta: 0,
    lifetimeRedeemedDelta: input.points,
  });

  await markDomainEventProcessed(client, eventId);

  return { status: "redeemed", transaction, balance: balance.balance };
}

export async function getMyPoints(userId: string) {
  const provider = await getProviderProfileByUserId(userId);
  if (!provider) {
    throw new HttpError(404, "Perfil de prestador no encontrado");
  }

  const balance = await getBalance(provider.id);
  const lifetimeEarned = balance?.lifetimeEarned ?? 0;
  const level = await getLevelForPointsRead(lifetimeEarned);
  const nextLevel = await getNextLevel(lifetimeEarned);

  return {
    providerId: provider.id,
    balance: balance?.balance ?? 0,
    lifetimeEarned,
    lifetimeRedeemed: balance?.lifetimeRedeemed ?? 0,
    level,
    nextLevel,
    progressToNextLevel: nextLevel
      ? {
          current: lifetimeEarned,
          required: nextLevel.minLifetimePoints,
          percent: Math.min(
            100,
            Math.round((lifetimeEarned / nextLevel.minLifetimePoints) * 100),
          ),
        }
      : null,
  };
}

export async function getMyTransactions(
  userId: string,
  query: PointTransactionsQueryInput,
) {
  const provider = await getProviderProfileByUserId(userId);
  if (!provider) {
    throw new HttpError(404, "Perfil de prestador no encontrado");
  }

  return listTransactions(provider.id, query.limit, query.offset);
}

export async function createRule(
  adminUserId: string,
  input: PointRuleCreateInput,
): Promise<PointRule> {
  try {
    return await withTransaction(async (client) => {
      await setAuditActor(client, adminUserId, "ADMIN");

      if (input.activate) {
        await deactivateActiveRules(client, input.eventType);
      }

      const version =
        input.version ?? (await getNextRuleVersion(client, input.eventType));

      return createPointRule(client, {
        eventType: input.eventType,
        version,
        points: input.points,
        conditions: input.conditions ?? {},
        limits: input.limits ?? {},
        active: input.activate,
        createdBy: adminUserId,
      });
    });
  } catch (error) {
    if (postgresErrorCode(error) === "23505") {
      throw new HttpError(
        409,
        "Ya existe una regla con esa versión para ese evento",
      );
    }
    throw error;
  }
}

export async function changeRuleActivation(
  adminUserId: string,
  ruleId: string,
  input: PointRuleActiveInput,
): Promise<PointRule> {
  return withTransaction(async (client) => {
    await setAuditActor(client, adminUserId, "ADMIN");

    const rule = await findPointRuleById(client, ruleId);
    if (!rule) {
      throw new HttpError(404, "Regla de puntos no encontrada");
    }

    if (input.active) {
      await deactivateActiveRules(client, rule.eventType, rule.id);
    }

    return setPointRuleActive(client, rule.id, input.active);
  });
}

export async function getPointRules(query: PointRuleQueryInput) {
  return listPointRules(query);
}
