import "server-only";

import type { PoolClient, QueryResult, QueryResultRow } from "pg";

import { getDbPool } from "@/server/db";

interface Queryable {
  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[],
  ): Promise<QueryResult<T>>;
}

export interface CommissionRates {
  baseRatePercent: number;
  formalizedRatePercent: number;
}

export interface CommissionEvent {
  id: string;
  bookingId: string;
  providerId: string;
  amountCop: number;
  ratePercent: number;
  commissionCop: number;
  status: "PENDING" | "SETTLED" | "REVERSED";
  createdAt: Date;
  settledAt: Date | null;
}

export interface EarningsSummary {
  providerId: string;
  grossCop: number;
  commissionCop: number;
  pendingCommissionCop: number;
  settledCommissionCop: number;
  completedBookings: number;
  avgTicketCop: number;
  formalizationStatus: string;
}

const defaultRates: CommissionRates = {
  baseRatePercent: 5,
  formalizedRatePercent: 10,
};

export async function getCommissionRates(): Promise<CommissionRates> {
  const result = await getDbPool().query<{ key: string; value: unknown }>(
    `SELECT key, value
       FROM system_settings
      WHERE key IN ('commission_rate_percent', 'commission_rate_formalized_percent')`,
  );

  const base = result.rows.find(
    (row) => row.key === "commission_rate_percent",
  )?.value;
  const formalized = result.rows.find(
    (row) => row.key === "commission_rate_formalized_percent",
  )?.value;

  return {
    baseRatePercent:
      base === undefined ? defaultRates.baseRatePercent : Number(base),
    formalizedRatePercent:
      formalized === undefined
        ? defaultRates.formalizedRatePercent
        : Number(formalized),
  };
}

export async function getLatestFormalizationStatus(
  db: Queryable,
  providerId: string,
): Promise<"FORMALIZED" | "IN_PROCESS" | "NOT_FORMALIZED"> {
  const result = await db.query<{
    status: "FORMALIZED" | "IN_PROCESS" | "NOT_FORMALIZED";
  }>(
    `SELECT CASE
              WHEN rr.status = 'ACTIVE' THEN 'FORMALIZED'
              WHEN rr.status = 'IN_PROCESS' THEN 'IN_PROCESS'
              ELSE 'NOT_FORMALIZED'
            END AS status
       FROM rnt_records rr
      WHERE rr.provider_id = $1
      ORDER BY rr.created_at DESC
      LIMIT 1`,
    [providerId],
  );

  return result.rows[0]?.status ?? "NOT_FORMALIZED";
}

export async function createCommissionEventIfAbsent(
  client: PoolClient,
  input: {
    bookingId: string;
    providerId: string;
    amountCop: number;
    ratePercent: number;
    commissionCop: number;
  },
): Promise<CommissionEvent | null> {
  const result = await client.query<CommissionEvent>(
    `INSERT INTO commission_events (
       booking_id, provider_id, amount_cop, rate_percent, commission_cop, status
     )
     VALUES ($1, $2, $3, $4, $5, 'PENDING')
     ON CONFLICT (booking_id) DO NOTHING
     RETURNING id,
               booking_id AS "bookingId",
               provider_id AS "providerId",
               amount_cop::float8 AS "amountCop",
               rate_percent::float8 AS "ratePercent",
               commission_cop::float8 AS "commissionCop",
               status,
               created_at AS "createdAt",
               settled_at AS "settledAt"`,
    [
      input.bookingId,
      input.providerId,
      input.amountCop,
      input.ratePercent,
      input.commissionCop,
    ],
  );

  return result.rows[0] ?? null;
}

export async function getEarnings(
  providerId: string,
): Promise<EarningsSummary | null> {
  const result = await getDbPool().query<EarningsSummary>(
    `SELECT m.provider_id AS "providerId",
            m.revenue_cop::float8 AS "grossCop",
            COALESCE(SUM(ce.commission_cop), 0)::float8 AS "commissionCop",
            COALESCE(SUM(ce.commission_cop) FILTER (WHERE ce.status = 'PENDING'), 0)::float8 AS "pendingCommissionCop",
            COALESCE(SUM(ce.commission_cop) FILTER (WHERE ce.status = 'SETTLED'), 0)::float8 AS "settledCommissionCop",
            m.completed_bookings AS "completedBookings",
            m.avg_ticket_cop::float8 AS "avgTicketCop",
            m.formalization_status AS "formalizationStatus"
       FROM v_provider_metrics m
       LEFT JOIN commission_events ce ON ce.provider_id = m.provider_id
      WHERE m.provider_id = $1
      GROUP BY m.provider_id,
               m.revenue_cop,
               m.completed_bookings,
               m.avg_ticket_cop,
               m.formalization_status`,
    [providerId],
  );

  return result.rows[0] ?? null;
}

export async function listCommissionEvents(
  providerId: string,
  limit: number,
  offset: number,
): Promise<{ items: CommissionEvent[]; total: number }> {
  const result = await getDbPool().query<
    CommissionEvent & { total: string }
  >(
    `SELECT id,
            booking_id AS "bookingId",
            provider_id AS "providerId",
            amount_cop::float8 AS "amountCop",
            rate_percent::float8 AS "ratePercent",
            commission_cop::float8 AS "commissionCop",
            status,
            created_at AS "createdAt",
            settled_at AS "settledAt",
            COUNT(*) OVER() AS total
       FROM commission_events
      WHERE provider_id = $1
      ORDER BY created_at DESC, id
      LIMIT $2 OFFSET $3`,
    [providerId, limit, offset],
  );

  return {
    total: result.rows[0] ? Number(result.rows[0].total) : 0,
    items: result.rows.map((row) => ({
      id: row.id,
      bookingId: row.bookingId,
      providerId: row.providerId,
      amountCop: row.amountCop,
      ratePercent: row.ratePercent,
      commissionCop: row.commissionCop,
      status: row.status,
      createdAt: row.createdAt,
      settledAt: row.settledAt,
    })),
  };
}

export async function updateCommissionRates(
  client: PoolClient,
  rates: CommissionRates,
  adminUserId: string,
): Promise<CommissionRates> {
  await client.query(
    `INSERT INTO system_settings (key, value, updated_by)
     VALUES ('commission_rate_percent', $1::jsonb, $3),
            ('commission_rate_formalized_percent', $2::jsonb, $3)
     ON CONFLICT (key) DO UPDATE
       SET value = EXCLUDED.value,
           updated_by = EXCLUDED.updated_by,
           updated_at = now()`,
    [
      JSON.stringify(rates.baseRatePercent),
      JSON.stringify(rates.formalizedRatePercent),
      adminUserId,
    ],
  );

  return rates;
}
