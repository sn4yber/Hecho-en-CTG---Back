import "server-only";

import type { PoolClient } from "pg";

import { getDbPool } from "@/server/db";

export interface PlatformFeeConfig {
  id: string;
  feeRate: number;
  maxFeeCapCop: number;
  gatewayShare: number;
  formalizationShare: number;
  communityShare: number;
  platformOpShare: number;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const configColumns = `
  id,
  fee_rate::float8 AS "feeRate",
  max_fee_cap_cop::float8 AS "maxFeeCapCop",
  gateway_share::float8 AS "gatewayShare",
  formalization_share::float8 AS "formalizationShare",
  community_share::float8 AS "communityShare",
  platform_op_share::float8 AS "platformOpShare",
  active,
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

export async function getActiveFeeConfig(
  db: PoolClient | ReturnType<typeof getDbPool> = getDbPool(),
): Promise<PlatformFeeConfig> {
  const result = await db.query<PlatformFeeConfig>(
    `SELECT ${configColumns} FROM platform_fee_config WHERE active LIMIT 1`,
  );

  if (!result.rows[0]) {
    throw new Error("No hay configuración activa de tarifa de plataforma");
  }

  return result.rows[0];
}

export async function updateFeeConfig(
  client: PoolClient,
  input: {
    feeRate: number;
    maxFeeCapCop: number;
    gatewayShare: number;
    formalizationShare: number;
    communityShare: number;
    platformOpShare: number;
  },
): Promise<PlatformFeeConfig> {
  await client.query("UPDATE platform_fee_config SET active = false WHERE active");

  const result = await client.query<PlatformFeeConfig>(
    `INSERT INTO platform_fee_config (
       fee_rate, max_fee_cap_cop, gateway_share, formalization_share,
       community_share, platform_op_share, active
     )
     VALUES ($1, $2, $3, $4, $5, $6, true)
     RETURNING ${configColumns}`,
    [
      input.feeRate,
      input.maxFeeCapCop,
      input.gatewayShare,
      input.formalizationShare,
      input.communityShare,
      input.platformOpShare,
    ],
  );

  return result.rows[0];
}

export async function createFeeBreakdown(
  client: PoolClient,
  input: {
    bookingId: string;
    gatewayShareCop: number;
    formalizationShareCop: number;
    communityShareCop: number;
    platformOpShareCop: number;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO booking_fee_breakdown (
       booking_id, gateway_share_cop, formalization_share_cop,
       community_share_cop, platform_op_share_cop
     )
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (booking_id) DO NOTHING`,
    [
      input.bookingId,
      input.gatewayShareCop,
      input.formalizationShareCop,
      input.communityShareCop,
      input.platformOpShareCop,
    ],
  );
}
