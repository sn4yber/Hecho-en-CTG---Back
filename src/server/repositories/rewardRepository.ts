import "server-only";

import type { PoolClient } from "pg";

import { getDbPool } from "@/server/db";

export type RewardType =
  | "FORMALIZATION_GRANT"
  | "MATERIALS"
  | "VISIBILITY"
  | "TRAINING"
  | "OTHER";

export type RedemptionStatus =
  | "REQUESTED"
  | "APPROVED"
  | "REJECTED"
  | "DELIVERED"
  | "CANCELLED";

export interface Reward {
  id: string;
  code: string;
  name: string;
  description: string | null;
  rewardType: RewardType;
  pointsRequired: number;
  stock: number | null;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface RewardRedemption {
  id: string;
  providerId: string;
  rewardId: string;
  pointsUsed: number;
  status: RedemptionStatus;
  requestedAt: Date;
  resolvedAt: Date | null;
  resolvedBy: string | null;
  notes: string | null;
  idempotencyKey: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface LockedRedemption extends RewardRedemption {
  providerUserId: string;
  providerBusinessName: string;
  rewardName: string;
  rewardCode: string;
  rewardType: RewardType;
}

const rewardColumns = `
  id,
  code,
  name,
  description,
  reward_type AS "rewardType",
  points_required AS "pointsRequired",
  stock,
  active,
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

const rewardSelect = `SELECT ${rewardColumns} FROM rewards`;

const redemptionSelect = `
  SELECT id,
         provider_id AS "providerId",
         reward_id AS "rewardId",
         points_used AS "pointsUsed",
         status,
         requested_at AS "requestedAt",
         resolved_at AS "resolvedAt",
         resolved_by AS "resolvedBy",
         notes,
         idempotency_key AS "idempotencyKey",
         created_at AS "createdAt",
         updated_at AS "updatedAt"
    FROM reward_redemptions
`;

export async function listAvailableRewards(): Promise<Reward[]> {
  const result = await getDbPool().query<Reward>(
    `${rewardSelect}
      WHERE active
        AND reward_type <> 'FORMALIZATION_GRANT'
        AND (stock IS NULL OR stock > 0)
      ORDER BY points_required ASC, name`,
  );

  return result.rows;
}

export async function getRewardForUpdate(
  client: PoolClient,
  rewardId: string,
): Promise<Reward | null> {
  const result = await client.query<Reward>(
    `${rewardSelect} WHERE id = $1 FOR UPDATE`,
    [rewardId],
  );

  return result.rows[0] ?? null;
}

export async function createReward(
  client: PoolClient,
  input: {
    code: string;
    name: string;
    description: string | null;
    rewardType: RewardType;
    pointsRequired: number;
    stock: number | null;
    active: boolean;
  },
): Promise<Reward> {
  const result = await client.query<Reward>(
    `INSERT INTO rewards (code, name, description, reward_type, points_required, stock, active)
     VALUES ($1, $2, $3, $4::reward_type, $5, $6, $7)
     RETURNING id,
               code,
               name,
               description,
               reward_type AS "rewardType",
               points_required AS "pointsRequired",
               stock,
               active,
               created_at AS "createdAt",
               updated_at AS "updatedAt"`,
    [
      input.code,
      input.name,
      input.description,
      input.rewardType,
      input.pointsRequired,
      input.stock,
      input.active,
    ],
  );

  return result.rows[0];
}

export async function listRewards(input: {
  active?: boolean;
  rewardType?: RewardType;
  limit: number;
  offset: number;
}): Promise<{ items: Reward[]; total: number }> {
  const result = await getDbPool().query<Reward & { total: string }>(
    `SELECT ${rewardColumns}, COUNT(*) OVER() AS total
       FROM rewards
      WHERE ($1::boolean IS NULL OR active = $1)
        AND ($2::reward_type IS NULL OR reward_type = $2)
      ORDER BY active DESC, points_required ASC, name
      LIMIT $3 OFFSET $4`,
    [
      input.active ?? null,
      input.rewardType ?? null,
      input.limit,
      input.offset,
    ],
  );

  return {
    total: result.rows[0] ? Number(result.rows[0].total) : 0,
    items: result.rows.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      description: row.description,
      rewardType: row.rewardType,
      pointsRequired: row.pointsRequired,
      stock: row.stock,
      active: row.active,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    })),
  };
}

export async function updateReward(
  client: PoolClient,
  rewardId: string,
  input: {
    name?: string;
    description?: string | null;
    pointsRequired?: number;
    stock?: number | null;
    active?: boolean;
  },
): Promise<Reward> {
  const assignments: string[] = [];
  const values: unknown[] = [rewardId];

  if (input.name !== undefined) {
    values.push(input.name);
    assignments.push(`name = $${values.length}`);
  }
  if (input.description !== undefined) {
    values.push(input.description);
    assignments.push(`description = $${values.length}`);
  }
  if (input.pointsRequired !== undefined) {
    values.push(input.pointsRequired);
    assignments.push(`points_required = $${values.length}`);
  }
  if (input.stock !== undefined) {
    values.push(input.stock);
    assignments.push(`stock = $${values.length}`);
  }
  if (input.active !== undefined) {
    values.push(input.active);
    assignments.push(`active = $${values.length}`);
  }

  if (assignments.length === 0) {
    const current = await client.query<Reward>(
      `${rewardSelect} WHERE id = $1`,
      [rewardId],
    );
    return current.rows[0];
  }

  const result = await client.query<Reward>(
    `UPDATE rewards
        SET ${assignments.join(", ")}, updated_at = now()
      WHERE id = $1
      RETURNING id,
                code,
                name,
                description,
                reward_type AS "rewardType",
                points_required AS "pointsRequired",
                stock,
                active,
                created_at AS "createdAt",
                updated_at AS "updatedAt"`,
    values,
  );

  return result.rows[0];
}

export async function createRedemptionIfAbsent(
  client: PoolClient,
  input: {
    providerId: string;
    rewardId: string;
    pointsUsed: number;
    idempotencyKey: string;
    notes: string | null;
  },
): Promise<RewardRedemption | null> {
  const result = await client.query<RewardRedemption>(
    `INSERT INTO reward_redemptions (
       provider_id, reward_id, points_used, idempotency_key, notes
     )
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (idempotency_key) DO NOTHING
     RETURNING id,
               provider_id AS "providerId",
               reward_id AS "rewardId",
               points_used AS "pointsUsed",
               status,
               requested_at AS "requestedAt",
               resolved_at AS "resolvedAt",
               resolved_by AS "resolvedBy",
               notes,
               idempotency_key AS "idempotencyKey",
               created_at AS "createdAt",
               updated_at AS "updatedAt"`,
    [
      input.providerId,
      input.rewardId,
      input.pointsUsed,
      input.idempotencyKey,
      input.notes,
    ],
  );

  return result.rows[0] ?? null;
}

export async function findRedemptionByIdempotencyKey(
  client: PoolClient,
  idempotencyKey: string,
): Promise<RewardRedemption | null> {
  const result = await client.query<RewardRedemption>(
    `${redemptionSelect} WHERE idempotency_key = $1`,
    [idempotencyKey],
  );

  return result.rows[0] ?? null;
}

export async function lockRedemption(
  client: PoolClient,
  redemptionId: string,
): Promise<LockedRedemption | null> {
  const result = await client.query<LockedRedemption>(
    `SELECT r.id,
            r.provider_id AS "providerId",
            r.reward_id AS "rewardId",
            r.points_used AS "pointsUsed",
            r.status,
            r.requested_at AS "requestedAt",
            r.resolved_at AS "resolvedAt",
            r.resolved_by AS "resolvedBy",
            r.notes,
            r.idempotency_key AS "idempotencyKey",
            r.created_at AS "createdAt",
            r.updated_at AS "updatedAt",
            p.user_id AS "providerUserId",
            p.business_name AS "providerBusinessName",
            rw.name AS "rewardName",
            rw.code AS "rewardCode",
            rw.reward_type AS "rewardType"
       FROM reward_redemptions r
       JOIN providers p ON p.id = r.provider_id
       JOIN rewards rw ON rw.id = r.reward_id
      WHERE r.id = $1
      FOR UPDATE OF r`,
    [redemptionId],
  );

  return result.rows[0] ?? null;
}

export async function setRedemptionStatus(
  client: PoolClient,
  input: {
    redemptionId: string;
    status: RedemptionStatus;
    resolvedBy: string;
    notes: string | null;
  },
): Promise<RewardRedemption> {
  const result = await client.query<RewardRedemption>(
    `UPDATE reward_redemptions
        SET status = $2::redemption_status,
            resolved_at = CASE WHEN $2::redemption_status = 'REQUESTED' THEN NULL ELSE now() END,
            resolved_by = $3,
            notes = COALESCE($4, notes),
            updated_at = now()
      WHERE id = $1
      RETURNING id,
                provider_id AS "providerId",
                reward_id AS "rewardId",
                points_used AS "pointsUsed",
                status,
                requested_at AS "requestedAt",
                resolved_at AS "resolvedAt",
                resolved_by AS "resolvedBy",
                notes,
                idempotency_key AS "idempotencyKey",
                created_at AS "createdAt",
                updated_at AS "updatedAt"`,
    [input.redemptionId, input.status, input.resolvedBy, input.notes],
  );

  return result.rows[0];
}

export async function decrementStock(
  client: PoolClient,
  rewardId: string,
): Promise<void> {
  await client.query(
    `UPDATE rewards
        SET stock = stock - 1, updated_at = now()
      WHERE id = $1 AND stock IS NOT NULL`,
    [rewardId],
  );
}

export async function incrementStock(
  client: PoolClient,
  rewardId: string,
): Promise<void> {
  await client.query(
    `UPDATE rewards
        SET stock = stock + 1, updated_at = now()
      WHERE id = $1 AND stock IS NOT NULL`,
    [rewardId],
  );
}

export async function listProviderRedemptions(
  providerId: string,
  input: { status?: RedemptionStatus; limit: number; offset: number },
): Promise<{ items: LockedRedemption[]; total: number }> {
  const result = await getDbPool().query<
    LockedRedemption & { total: string }
  >(
    `SELECT r.id,
            r.provider_id AS "providerId",
            r.reward_id AS "rewardId",
            r.points_used AS "pointsUsed",
            r.status,
            r.requested_at AS "requestedAt",
            r.resolved_at AS "resolvedAt",
            r.resolved_by AS "resolvedBy",
            r.notes,
            r.idempotency_key AS "idempotencyKey",
            r.created_at AS "createdAt",
            r.updated_at AS "updatedAt",
            p.user_id AS "providerUserId",
            p.business_name AS "providerBusinessName",
            rw.name AS "rewardName",
            rw.code AS "rewardCode",
            rw.reward_type AS "rewardType",
            COUNT(*) OVER() AS total
       FROM reward_redemptions r
       JOIN providers p ON p.id = r.provider_id
       JOIN rewards rw ON rw.id = r.reward_id
      WHERE r.provider_id = $1
        AND ($2::redemption_status IS NULL OR r.status = $2)
      ORDER BY r.requested_at DESC, r.id
      LIMIT $3 OFFSET $4`,
    [providerId, input.status ?? null, input.limit, input.offset],
  );

  return {
    total: result.rows[0] ? Number(result.rows[0].total) : 0,
    items: result.rows.map((row) => ({
      id: row.id,
      providerId: row.providerId,
      rewardId: row.rewardId,
      pointsUsed: row.pointsUsed,
      status: row.status,
      requestedAt: row.requestedAt,
      resolvedAt: row.resolvedAt,
      resolvedBy: row.resolvedBy,
      notes: row.notes,
      idempotencyKey: row.idempotencyKey,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      providerUserId: row.providerUserId,
      providerBusinessName: row.providerBusinessName,
      rewardName: row.rewardName,
      rewardCode: row.rewardCode,
      rewardType: row.rewardType,
    })),
  };
}

export async function listAdminRedemptions(input: {
  status?: RedemptionStatus;
  limit: number;
  offset: number;
}): Promise<{ items: LockedRedemption[]; total: number }> {
  const result = await getDbPool().query<
    LockedRedemption & { total: string }
  >(
    `SELECT r.id,
            r.provider_id AS "providerId",
            r.reward_id AS "rewardId",
            r.points_used AS "pointsUsed",
            r.status,
            r.requested_at AS "requestedAt",
            r.resolved_at AS "resolvedAt",
            r.resolved_by AS "resolvedBy",
            r.notes,
            r.idempotency_key AS "idempotencyKey",
            r.created_at AS "createdAt",
            r.updated_at AS "updatedAt",
            p.user_id AS "providerUserId",
            p.business_name AS "providerBusinessName",
            rw.name AS "rewardName",
            rw.code AS "rewardCode",
            rw.reward_type AS "rewardType",
            COUNT(*) OVER() AS total
       FROM reward_redemptions r
       JOIN providers p ON p.id = r.provider_id
       JOIN rewards rw ON rw.id = r.reward_id
      WHERE ($1::redemption_status IS NULL OR r.status = $1)
      ORDER BY r.requested_at DESC, r.id
      LIMIT $2 OFFSET $3`,
    [input.status ?? null, input.limit, input.offset],
  );

  return {
    total: result.rows[0] ? Number(result.rows[0].total) : 0,
    items: result.rows.map((row) => ({
      id: row.id,
      providerId: row.providerId,
      rewardId: row.rewardId,
      pointsUsed: row.pointsUsed,
      status: row.status,
      requestedAt: row.requestedAt,
      resolvedAt: row.resolvedAt,
      resolvedBy: row.resolvedBy,
      notes: row.notes,
      idempotencyKey: row.idempotencyKey,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      providerUserId: row.providerUserId,
      providerBusinessName: row.providerBusinessName,
      rewardName: row.rewardName,
      rewardCode: row.rewardCode,
      rewardType: row.rewardType,
    })),
  };
}
