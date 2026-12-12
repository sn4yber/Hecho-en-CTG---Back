import "server-only";

import type { PoolClient } from "pg";

import { getDbPool } from "@/server/db";

export type PointMovementType = "EARN" | "REDEEM" | "REVERSAL" | "ADJUSTMENT";

export interface PointRule {
  id: string;
  eventType: string;
  version: number;
  points: number;
  conditions: Record<string, unknown>;
  limits: Record<string, unknown>;
  active: boolean;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  createdAt: Date;
}

export interface PointTransaction {
  id: string;
  providerId: string;
  eventType: string;
  movementType: PointMovementType;
  points: number;
  referenceType: string | null;
  referenceId: string | null;
  idempotencyKey: string;
  ruleId: string | null;
  ruleVersion: number | null;
  reversalOfId: string | null;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

export interface ProviderBalance {
  providerId: string;
  balance: number;
  lifetimeEarned: number;
  lifetimeRedeemed: number;
  levelId: string | null;
  updatedAt: Date;
}

export interface PointLevel {
  id: string;
  code: string;
  name: string;
  position: number;
  minLifetimePoints: number;
  benefits: string | null;
}

interface PointRuleRow {
  id: string;
  eventType: string;
  version: number;
  points: number;
  conditions: Record<string, unknown>;
  limits: Record<string, unknown>;
  active: boolean;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  createdAt: Date;
}

const pointRuleColumns = `
  id,
  event_type AS "eventType",
  version,
  points,
  conditions,
  limits,
  active,
  effective_from AS "effectiveFrom",
  effective_to AS "effectiveTo",
  created_at AS "createdAt"
`;

const pointRuleSelect = `SELECT ${pointRuleColumns} FROM point_rules`;

export async function findActiveRule(
  client: PoolClient,
  eventType: string,
): Promise<PointRule | null> {
  const result = await client.query<PointRuleRow>(
    `${pointRuleSelect}
      WHERE event_type = $1
        AND active
        AND effective_from <= now()
        AND (effective_to IS NULL OR effective_to > now())
      ORDER BY version DESC
      LIMIT 1
      FOR SHARE`,
    [eventType],
  );

  return result.rows[0] ?? null;
}

export async function findTransactionByIdempotencyKey(
  client: PoolClient,
  idempotencyKey: string,
): Promise<PointTransaction | null> {
  const result = await client.query<PointTransaction>(
    `SELECT id,
            provider_id AS "providerId",
            event_type AS "eventType",
            movement_type AS "movementType",
            points,
            reference_type AS "referenceType",
            reference_id AS "referenceId",
            idempotency_key AS "idempotencyKey",
            rule_id AS "ruleId",
            rule_version AS "ruleVersion",
            reversal_of_id AS "reversalOfId",
            metadata,
            created_at AS "createdAt"
       FROM point_transactions
      WHERE idempotency_key = $1`,
    [idempotencyKey],
  );

  return result.rows[0] ?? null;
}

export async function findReversalOf(
  client: PoolClient,
  originalTransactionId: string,
): Promise<PointTransaction | null> {
  const result = await client.query<PointTransaction>(
    `SELECT id,
            provider_id AS "providerId",
            event_type AS "eventType",
            movement_type AS "movementType",
            points,
            reference_type AS "referenceType",
            reference_id AS "referenceId",
            idempotency_key AS "idempotencyKey",
            rule_id AS "ruleId",
            rule_version AS "ruleVersion",
            reversal_of_id AS "reversalOfId",
            metadata,
            created_at AS "createdAt"
       FROM point_transactions
      WHERE reversal_of_id = $1
      LIMIT 1`,
    [originalTransactionId],
  );

  return result.rows[0] ?? null;
}

export async function createDomainEventIfAbsent(
  client: PoolClient,
  input: {
    eventType: string;
    aggregateType: string;
    aggregateId: string;
    providerId: string;
    payload: Record<string, unknown>;
    idempotencyKey: string;
  },
): Promise<string | null> {
  const result = await client.query<{ id: string }>(
    `INSERT INTO domain_events (
       event_type, aggregate_type, aggregate_id, provider_id, payload, idempotency_key
     )
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (idempotency_key) DO NOTHING
     RETURNING id`,
    [
      input.eventType,
      input.aggregateType,
      input.aggregateId,
      input.providerId,
      input.payload,
      input.idempotencyKey,
    ],
  );

  return result.rows[0]?.id ?? null;
}

export async function markDomainEventProcessed(
  client: PoolClient,
  eventId: string,
): Promise<void> {
  await client.query(
    `UPDATE domain_events
        SET status = 'PROCESSED', processed_at = now()
      WHERE id = $1`,
    [eventId],
  );
}

export async function insertPointTransactionIfAbsent(
  client: PoolClient,
  input: {
    providerId: string;
    eventType: string;
    movementType: PointMovementType;
    points: number;
    referenceType: string | null;
    referenceId: string | null;
    idempotencyKey: string;
    ruleId: string | null;
    ruleVersion: number | null;
    domainEventId: string | null;
    reversalOfId: string | null;
    metadata: Record<string, unknown>;
    createdBy: string | null;
  },
): Promise<PointTransaction | null> {
  const result = await client.query<PointTransaction>(
    `INSERT INTO point_transactions (
       provider_id, event_type, movement_type, points, reference_type, reference_id,
       idempotency_key, rule_id, rule_version, domain_event_id, reversal_of_id,
       metadata, created_by
     )
     VALUES ($1, $2, $3::point_movement_type, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     ON CONFLICT (idempotency_key) DO NOTHING
     RETURNING id,
               provider_id AS "providerId",
               event_type AS "eventType",
               movement_type AS "movementType",
               points,
               reference_type AS "referenceType",
               reference_id AS "referenceId",
               idempotency_key AS "idempotencyKey",
               rule_id AS "ruleId",
               rule_version AS "ruleVersion",
               reversal_of_id AS "reversalOfId",
               metadata,
               created_at AS "createdAt"`,
    [
      input.providerId,
      input.eventType,
      input.movementType,
      input.points,
      input.referenceType,
      input.referenceId,
      input.idempotencyKey,
      input.ruleId,
      input.ruleVersion,
      input.domainEventId,
      input.reversalOfId,
      input.metadata,
      input.createdBy,
    ],
  );

  return result.rows[0] ?? null;
}

export async function applyBalanceChange(
  client: PoolClient,
  input: {
    providerId: string;
    balanceDelta: number;
    lifetimeEarnedDelta: number;
    lifetimeRedeemedDelta: number;
  },
): Promise<ProviderBalance> {
  const updated = await client.query<ProviderBalance>(
    `UPDATE provider_point_balances
        SET balance = balance + $2,
            lifetime_earned = lifetime_earned + $3,
            lifetime_redeemed = lifetime_redeemed + $4,
            updated_at = now()
      WHERE provider_id = $1
      RETURNING provider_id AS "providerId",
                balance,
                lifetime_earned AS "lifetimeEarned",
                lifetime_redeemed AS "lifetimeRedeemed",
                level_id AS "levelId",
                updated_at AS "updatedAt"`,
    [
      input.providerId,
      input.balanceDelta,
      input.lifetimeEarnedDelta,
      input.lifetimeRedeemedDelta,
    ],
  );

  if (updated.rows[0]) {
    return updated.rows[0];
  }

  const inserted = await client.query<ProviderBalance>(
    `INSERT INTO provider_point_balances (
       provider_id, balance, lifetime_earned, lifetime_redeemed
     )
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (provider_id) DO UPDATE
       SET balance = provider_point_balances.balance + EXCLUDED.balance,
           lifetime_earned = provider_point_balances.lifetime_earned + EXCLUDED.lifetime_earned,
           lifetime_redeemed = provider_point_balances.lifetime_redeemed + EXCLUDED.lifetime_redeemed,
           updated_at = now()
     RETURNING provider_id AS "providerId",
               balance,
               lifetime_earned AS "lifetimeEarned",
               lifetime_redeemed AS "lifetimeRedeemed",
               level_id AS "levelId",
               updated_at AS "updatedAt"`,
    [
      input.providerId,
      input.balanceDelta,
      input.lifetimeEarnedDelta,
      input.lifetimeRedeemedDelta,
    ],
  );

  return inserted.rows[0];
}

export async function getBalance(
  providerId: string,
): Promise<ProviderBalance | null> {
  const result = await getDbPool().query<ProviderBalance>(
    `SELECT provider_id AS "providerId",
            balance,
            lifetime_earned AS "lifetimeEarned",
            lifetime_redeemed AS "lifetimeRedeemed",
            level_id AS "levelId",
            updated_at AS "updatedAt"
       FROM provider_point_balances
      WHERE provider_id = $1`,
    [providerId],
  );

  return result.rows[0] ?? null;
}

export async function getBalanceForUpdate(
  client: PoolClient,
  providerId: string,
): Promise<ProviderBalance | null> {
  const result = await client.query<ProviderBalance>(
    `SELECT provider_id AS "providerId",
            balance,
            lifetime_earned AS "lifetimeEarned",
            lifetime_redeemed AS "lifetimeRedeemed",
            level_id AS "levelId",
            updated_at AS "updatedAt"
       FROM provider_point_balances
      WHERE provider_id = $1
      FOR UPDATE`,
    [providerId],
  );

  return result.rows[0] ?? null;
}

export async function countEventTransactionsSince(
  client: PoolClient,
  input: { providerId: string; eventType: string; interval: string },
): Promise<number> {
  const result = await client.query<{ total: number }>(
    `SELECT count(*)::int AS total
       FROM point_transactions
      WHERE provider_id = $1
        AND event_type = $2
        AND movement_type = 'EARN'
        AND created_at >= now() - $3::interval`,
    [input.providerId, input.eventType, input.interval],
  );

  return result.rows[0].total;
}

export async function listTransactions(
  providerId: string,
  limit: number,
  offset: number,
): Promise<{ items: PointTransaction[]; total: number }> {
  const result = await getDbPool().query<PointTransaction & { total: string }>(
    `SELECT id,
            provider_id AS "providerId",
            event_type AS "eventType",
            movement_type AS "movementType",
            points,
            reference_type AS "referenceType",
            reference_id AS "referenceId",
            idempotency_key AS "idempotencyKey",
            rule_id AS "ruleId",
            rule_version AS "ruleVersion",
            reversal_of_id AS "reversalOfId",
            metadata,
            created_at AS "createdAt",
            COUNT(*) OVER() AS total
       FROM point_transactions
      WHERE provider_id = $1
      ORDER BY created_at DESC, id DESC
      LIMIT $2 OFFSET $3`,
    [providerId, limit, offset],
  );

  return {
    total: result.rows[0] ? Number(result.rows[0].total) : 0,
    items: result.rows.map((row) => ({
      id: row.id,
      providerId: row.providerId,
      eventType: row.eventType,
      movementType: row.movementType,
      points: row.points,
      referenceType: row.referenceType,
      referenceId: row.referenceId,
      idempotencyKey: row.idempotencyKey,
      ruleId: row.ruleId,
      ruleVersion: row.ruleVersion,
      reversalOfId: row.reversalOfId,
      metadata: row.metadata,
      createdAt: row.createdAt,
    })),
  };
}

export async function getLevelForPoints(
  client: PoolClient,
  points: number,
): Promise<PointLevel | null> {
  const result = await client.query<PointLevel>(
    `SELECT id, code, name, position, min_lifetime_points AS "minLifetimePoints", benefits
       FROM levels
      WHERE min_lifetime_points <= $1
      ORDER BY min_lifetime_points DESC
      LIMIT 1`,
    [points],
  );

  return result.rows[0] ?? null;
}

export async function getNextLevel(
  points: number,
): Promise<PointLevel | null> {
  const result = await getDbPool().query<PointLevel>(
    `SELECT id, code, name, position, min_lifetime_points AS "minLifetimePoints", benefits
       FROM levels
      WHERE min_lifetime_points > $1
      ORDER BY min_lifetime_points ASC
      LIMIT 1`,
    [points],
  );

  return result.rows[0] ?? null;
}

export async function getLevelForPointsRead(
  points: number,
): Promise<PointLevel | null> {
  const result = await getDbPool().query<PointLevel>(
    `SELECT id, code, name, position, min_lifetime_points AS "minLifetimePoints", benefits
       FROM levels
      WHERE min_lifetime_points <= $1
      ORDER BY min_lifetime_points DESC
      LIMIT 1`,
    [points],
  );

  return result.rows[0] ?? null;
}

export async function setBalanceLevel(
  client: PoolClient,
  providerId: string,
  levelId: string | null,
): Promise<void> {
  await client.query(
    `UPDATE provider_point_balances
        SET level_id = $2, updated_at = now()
      WHERE provider_id = $1`,
    [providerId, levelId],
  );
}

export async function getNextRuleVersion(
  client: PoolClient,
  eventType: string,
): Promise<number> {
  const result = await client.query<{ version: number }>(
    `SELECT COALESCE(MAX(version), 0) + 1 AS version
       FROM point_rules
      WHERE event_type = $1`,
    [eventType],
  );

  return result.rows[0].version;
}

export async function deactivateActiveRules(
  client: PoolClient,
  eventType: string,
  exceptRuleId: string | null = null,
): Promise<void> {
  await client.query(
    `UPDATE point_rules
        SET active = false, updated_at = now()
      WHERE event_type = $1
        AND active
        AND ($2::uuid IS NULL OR id <> $2)`,
    [eventType, exceptRuleId],
  );
}

export async function createPointRule(
  client: PoolClient,
  input: {
    eventType: string;
    version: number;
    points: number;
    conditions: Record<string, unknown>;
    limits: Record<string, unknown>;
    active: boolean;
    createdBy: string;
  },
): Promise<PointRule> {
  const result = await client.query<PointRuleRow>(
    `INSERT INTO point_rules (
       event_type, version, points, conditions, limits, active, created_by
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id,
               event_type AS "eventType",
               version,
               points,
               conditions,
               limits,
               active,
               effective_from AS "effectiveFrom",
               effective_to AS "effectiveTo",
               created_at AS "createdAt"`,
    [
      input.eventType,
      input.version,
      input.points,
      input.conditions,
      input.limits,
      input.active,
      input.createdBy,
    ],
  );

  return result.rows[0];
}

export async function findPointRuleById(
  client: PoolClient,
  ruleId: string,
): Promise<PointRule | null> {
  const result = await client.query<PointRuleRow>(
    `${pointRuleSelect} WHERE id = $1`,
    [ruleId],
  );

  return result.rows[0] ?? null;
}

export async function setPointRuleActive(
  client: PoolClient,
  ruleId: string,
  active: boolean,
): Promise<PointRule> {
  const result = await client.query<PointRuleRow>(
    `UPDATE point_rules
        SET active = $2, updated_at = now()
      WHERE id = $1
      RETURNING id,
                event_type AS "eventType",
                version,
                points,
                conditions,
                limits,
                active,
                effective_from AS "effectiveFrom",
                effective_to AS "effectiveTo",
                created_at AS "createdAt"`,
    [ruleId, active],
  );

  return result.rows[0];
}

export async function listPointRules(input: {
  eventType?: string;
  active?: boolean;
  limit: number;
  offset: number;
}): Promise<{ items: PointRule[]; total: number }> {
  const result = await getDbPool().query<PointRuleRow & { total: string }>(
    `SELECT ${pointRuleColumns}, COUNT(*) OVER() AS total
       FROM point_rules
      WHERE ($1::text IS NULL OR event_type = $1)
        AND ($2::boolean IS NULL OR active = $2)
      ORDER BY event_type, version DESC
      LIMIT $3 OFFSET $4`,
    [input.eventType ?? null, input.active ?? null, input.limit, input.offset],
  );

  return {
    total: result.rows[0] ? Number(result.rows[0].total) : 0,
    items: result.rows.map((row) => ({
      id: row.id,
      eventType: row.eventType,
      version: row.version,
      points: row.points,
      conditions: row.conditions,
      limits: row.limits,
      active: row.active,
      effectiveFrom: row.effectiveFrom,
      effectiveTo: row.effectiveTo,
      createdAt: row.createdAt,
    })),
  };
}
