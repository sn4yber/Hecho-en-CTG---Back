import "server-only";

import type { PoolClient } from "pg";

import { getDbPool } from "@/server/db";

export type ProviderLevel =
  | "RECONOCIDO"
  | "CAPACITADO"
  | "CONFIABLE"
  | "FORMALIZADO";

export interface ProviderLevelContext {
  providerId: string;
  businessName: string;
  providerType: "STANDARD" | "VOZ_DEL_BARRIO" | "GUIDE";
  level: ProviderLevel;
  createdAt: Date;
  formalizationStatus: string;
  hasActiveSeal: boolean;
  confirmActiveAt: Date | null;
  formalizationStartedAt: Date | null;
  formalizationLastStepAt: Date | null;
  trainingCompleted: number;
  trainingTotal: number;
  upheldComplaints: number;
  step1Done: boolean;
}

const levelColumns = `
  p.id AS "providerId",
  p.business_name AS "businessName",
  p.provider_type AS "providerType",
  p.level,
  p.created_at AS "createdAt",
  COALESCE(rnt.formalization_status, 'NOT_FORMALIZED') AS "formalizationStatus",
  EXISTS (
    SELECT 1 FROM seals s
     WHERE s.provider_id = p.id AND s.status = 'ACTIVE'
  ) AS "hasActiveSeal",
  p.confirm_active_at AS "confirmActiveAt",
  p.formalization_started_at AS "formalizationStartedAt",
  p.formalization_last_step_at AS "formalizationLastStepAt",
  COALESCE(training.completed, 0) AS "trainingCompleted",
  COALESCE(training.total, 0) AS "trainingTotal",
  COALESCE(complaints.upheld, 0) AS "upheldComplaints",
  COALESCE(steps.step1_done, false) AS "step1Done"
`;

const levelJoins = `
  FROM providers p
  LEFT JOIN LATERAL (
    SELECT CASE
             WHEN rr.status = 'ACTIVE' THEN 'FORMALIZED'
             WHEN rr.status = 'IN_PROCESS' THEN 'IN_PROCESS'
             ELSE 'NOT_FORMALIZED'
           END AS formalization_status
      FROM rnt_records rr
     WHERE rr.provider_id = p.id
     ORDER BY rr.created_at DESC
     LIMIT 1
  ) rnt ON true
  LEFT JOIN LATERAL (
    SELECT count(*) FILTER (WHERE m.active)::int AS total,
           count(*) FILTER (
             WHERE m.active
               AND p2.status = 'DONE'
               AND (p.provider_type <> 'VOZ_DEL_BARRIO'
                    OR m.code IN ('ATENCION_TURISTA', 'PRECIOS_FINANZAS'))
           )::int AS completed
      FROM training_modules m
      LEFT JOIN provider_training_progress p2
        ON p2.module_id = m.id AND p2.provider_id = p.id
  ) training ON true
  LEFT JOIN LATERAL (
    SELECT count(*)::int AS upheld
      FROM complaints c
      JOIN seals s ON s.id = c.seal_id
     WHERE s.provider_id = p.id
       AND c.status = 'UPHELD'
       AND c.opened_at >= now() - interval '180 days'
  ) complaints ON true
  LEFT JOIN LATERAL (
    SELECT EXISTS (
      SELECT 1
        FROM provider_formalization_progress fp
        JOIN formalization_steps fs ON fs.id = fp.step_id
       WHERE fp.provider_id = p.id
         AND fp.status = 'DONE'
         AND fs.position = 1
    ) AS step1_done
  ) steps ON true
`;

export async function getProviderLevelContext(
  providerId: string,
  db: PoolClient | ReturnType<typeof getDbPool> = getDbPool(),
): Promise<ProviderLevelContext | null> {
  const result = await db.query<ProviderLevelContext>(
    `SELECT ${levelColumns} ${levelJoins} WHERE p.id = $1`,
    [providerId],
  );

  return result.rows[0] ?? null;
}

export async function setProviderLevel(
  client: PoolClient,
  providerId: string,
  level: ProviderLevel,
): Promise<void> {
  await client.query(
    "UPDATE providers SET level = $2, updated_at = now() WHERE id = $1",
    [providerId, level],
  );
}

export async function setConfirmActive(
  client: PoolClient,
  providerId: string,
): Promise<void> {
  await client.query(
    "UPDATE providers SET confirm_active_at = now(), updated_at = now() WHERE id = $1",
    [providerId],
  );
}

export async function setFormalizationStarted(
  client: PoolClient,
  providerId: string,
): Promise<void> {
  await client.query(
    `UPDATE providers
        SET formalization_started_at = COALESCE(formalization_started_at, now()),
            formalization_last_step_at = now(),
            updated_at = now()
      WHERE id = $1`,
    [providerId],
  );
}

export async function touchFormalizationStep(
  client: PoolClient,
  providerId: string,
): Promise<void> {
  await client.query(
    `UPDATE providers
        SET formalization_last_step_at = now(),
            updated_at = now()
      WHERE id = $1`,
    [providerId],
  );
}

export async function setDeadlineStatus(  client: PoolClient,
  providerId: string,
  status: string,
): Promise<void> {
  await client.query(
    "UPDATE providers SET formalization_deadline_status = $2, updated_at = now() WHERE id = $1",
    [providerId, status],
  );
}

export async function getFormalizationFund(providerId: string) {
  const [provider, movements] = await Promise.all([
    getDbPool().query<{ balance: number }>(
      "SELECT formalization_fund_balance_cop::float8 AS balance FROM providers WHERE id = $1",
      [providerId],
    ),
    getDbPool().query<{
      id: string;
      bookingId: string | null;
      movementType: string;
      amountCop: number;
      note: string | null;
      createdAt: Date;
    }>(
      `SELECT id,
              booking_id AS "bookingId",
              movement_type AS "movementType",
              amount_cop::float8 AS "amountCop",
              note,
              created_at AS "createdAt"
         FROM formalization_fund_ledger
        WHERE provider_id = $1
        ORDER BY created_at DESC, id`,
      [providerId],
    ),
  ]);

  return {
    balanceCop: provider.rows[0]?.balance ?? 0,
    movements: movements.rows,
  };
}

export async function getFormalizationShareForBooking(
  client: PoolClient,
  bookingId: string,
): Promise<number> {
  const result = await client.query<{ share: number }>(
    `SELECT formalization_share_cop::float8 AS share
       FROM booking_fee_breakdown
      WHERE booking_id = $1`,
    [bookingId],
  );

  return result.rows[0]?.share ?? 0;
}

export async function countUpheldComplaintsForProvider(
  client: PoolClient,
  providerId: string,
): Promise<number> {
  const result = await client.query<{ count: string }>(
    `SELECT count(*)::text AS count
       FROM complaints c
       JOIN seals s ON s.id = c.seal_id
      WHERE s.provider_id = $1
        AND c.status = 'UPHELD'
        AND c.opened_at >= now() - interval '180 days'`,
    [providerId],
  );

  return Number(result.rows[0]?.count ?? 0);
}

export async function creditFormalizationFund(  client: PoolClient,
  input: {
    providerId: string;
    bookingId: string;
    amountCop: number;
    note: string;
  },
): Promise<void> {
  if (input.amountCop <= 0) return;

  const inserted = await client.query(
    `INSERT INTO formalization_fund_ledger (
       provider_id, booking_id, movement_type, amount_cop, note
     )
     VALUES ($1, $2, 'CREDIT', $3, $4)
     ON CONFLICT (booking_id) DO NOTHING
     RETURNING id`,
    [input.providerId, input.bookingId, input.amountCop, input.note],
  );

  if (inserted.rowCount === 0) return;

  await client.query(
    `UPDATE providers
        SET formalization_fund_balance_cop =
              formalization_fund_balance_cop + $2,
            updated_at = now()
      WHERE id = $1`,
    [input.providerId, input.amountCop],
  );
}
