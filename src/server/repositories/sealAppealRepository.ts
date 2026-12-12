import "server-only";

import type { PoolClient } from "pg";

import { getDbPool } from "@/server/db";

export interface SealAppeal {
  id: string;
  sealId: string;
  providerId: string;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  resolvedBy: string | null;
  resolution: string | null;
  resolvedAt: Date | null;
  createdAt: Date;
}

const appealColumns = `
  id,
  seal_id AS "sealId",
  provider_id AS "providerId",
  reason,
  status,
  resolved_by AS "resolvedBy",
  resolution,
  resolved_at AS "resolvedAt",
  created_at AS "createdAt"
`;

export async function createSealAppeal(
  client: PoolClient,
  input: { sealId: string; providerId: string; reason: string },
): Promise<SealAppeal> {
  const result = await client.query<SealAppeal>(
    `INSERT INTO seal_appeals (seal_id, provider_id, reason)
     VALUES ($1, $2, $3)
     RETURNING ${appealColumns}`,
    [input.sealId, input.providerId, input.reason],
  );

  return result.rows[0];
}

export async function findPendingAppeal(
  sealId: string,
): Promise<SealAppeal | null> {
  const result = await getDbPool().query<SealAppeal>(
    `SELECT ${appealColumns}
       FROM seal_appeals
      WHERE seal_id = $1 AND status = 'PENDING'
      ORDER BY created_at DESC
      LIMIT 1`,
    [sealId],
  );

  return result.rows[0] ?? null;
}

export async function resolveAppeal(
  client: PoolClient,
  input: {
    appealId: string;
    adminUserId: string;
    status: "APPROVED" | "REJECTED";
    resolution: string | null;
  },
): Promise<SealAppeal> {
  const result = await client.query<SealAppeal>(
    `UPDATE seal_appeals
        SET status = $2,
            resolved_by = $3,
            resolution = $4,
            resolved_at = now()
      WHERE id = $1 AND status = 'PENDING'
      RETURNING ${appealColumns}`,
    [input.appealId, input.status, input.adminUserId, input.resolution],
  );

  return result.rows[0];
}
