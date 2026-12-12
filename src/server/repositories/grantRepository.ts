import "server-only";

import type { PoolClient, QueryResult, QueryResultRow } from "pg";

import { getDbPool } from "@/server/db";

interface Queryable {
  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[],
  ): Promise<QueryResult<T>>;
}

export type GrantStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "UNDER_REVIEW"
  | "APPROVED"
  | "REJECTED"
  | "PAID"
  | "CLOSED"
  | "CANCELLED";

export interface GrantSettings {
  pointsRequired: number;
  minCompletedBookings: number;
  minDaysActive: number;
  amountCop: number;
  requiresTraining: boolean;
}

export interface GrantEligibilityInput {
  providerId: string;
  formalizationStatus: "NOT_FORMALIZED" | "IN_PROCESS" | "FORMALIZED";
  createdAt: Date;
  completedBookings: number;
  pointsBalance: number;
  trainingCompleted: number;
  trainingTotal: number;
}

export interface FormalizationGrant {
  id: string;
  providerId: string;
  rewardId: string | null;
  programBudgetId: string | null;
  pointsUsed: number;
  amountCop: number;
  status: GrantStatus;
  requestedAt: Date;
  submittedAt: Date | null;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  approvedBy: string | null;
  approvedAt: Date | null;
  paidAt: Date | null;
  closedAt: Date | null;
  resolutionNote: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface GrantWithProvider extends FormalizationGrant {
  businessName: string;
  neighborhood: string;
  providerUserId: string;
  budgetCode: string | null;
}

export interface ProgramBudget {
  id: string;
  code: string;
  name: string;
  periodStart: string;
  periodEnd: string;
  amountCop: number;
  committedCop: number;
  paidCop: number;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface GrantEvent {
  id: string;
  grantId: string;
  eventType: string;
  fromStatus: GrantStatus | null;
  toStatus: GrantStatus;
  actorUserId: string | null;
  reason: string | null;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

export interface GrantDocument {
  id: string;
  storageKey: string;
  fileName: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  createdAt: Date;
}

const grantColumns = `
  id,
  provider_id AS "providerId",
  reward_id AS "rewardId",
  program_budget_id AS "programBudgetId",
  points_used AS "pointsUsed",
  amount_cop::float8 AS "amountCop",
  status,
  requested_at AS "requestedAt",
  submitted_at AS "submittedAt",
  reviewed_by AS "reviewedBy",
  reviewed_at AS "reviewedAt",
  approved_by AS "approvedBy",
  approved_at AS "approvedAt",
  paid_at AS "paidAt",
  closed_at AS "closedAt",
  resolution_note AS "resolutionNote",
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

const budgetColumns = `
  id,
  code,
  name,
  period_start AS "periodStart",
  period_end AS "periodEnd",
  amount_cop::float8 AS "amountCop",
  committed_cop::float8 AS "committedCop",
  paid_cop::float8 AS "paidCop",
  active,
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

export async function getGrantSettings(): Promise<GrantSettings> {
  const result = await getDbPool().query<{ key: string; value: unknown }>(
    `SELECT key, value
       FROM system_settings
      WHERE key IN (
        'formalization_grant_points_required',
        'formalization_grant_min_completed_bookings',
        'formalization_grant_min_days_active',
        'formalization_grant_amount_cop',
        'formalization_grant_requires_training'
      )`,
  );

  const settings = new Map(result.rows.map((row) => [row.key, row.value]));
  const number = (key: string, fallback: number) => {
    const value = settings.get(key);
    return value === undefined ? fallback : Number(value);
  };

  return {
    pointsRequired: number("formalization_grant_points_required", 500),
    minCompletedBookings: number(
      "formalization_grant_min_completed_bookings",
      3,
    ),
    minDaysActive: number("formalization_grant_min_days_active", 0),
    amountCop: number("formalization_grant_amount_cop", 150000),
    requiresTraining: settings.get("formalization_grant_requires_training") === true,
  };
}

export async function updateGrantSettings(
  client: PoolClient,
  settings: GrantSettings,
  adminUserId: string,
): Promise<GrantSettings> {
  const values: Array<[string, string]> = [
    ["formalization_grant_points_required", JSON.stringify(settings.pointsRequired)],
    [
      "formalization_grant_min_completed_bookings",
      JSON.stringify(settings.minCompletedBookings),
    ],
    ["formalization_grant_min_days_active", JSON.stringify(settings.minDaysActive)],
    ["formalization_grant_amount_cop", JSON.stringify(settings.amountCop)],
    [
      "formalization_grant_requires_training",
      JSON.stringify(settings.requiresTraining),
    ],
  ];

  for (const [key, value] of values) {
    await client.query(
      `INSERT INTO system_settings (key, value, updated_by)
       VALUES ($1, $2::jsonb, $3)
       ON CONFLICT (key) DO UPDATE
         SET value = EXCLUDED.value,
             updated_by = EXCLUDED.updated_by,
             updated_at = now()`,
      [key, value, adminUserId],
    );
  }

  return settings;
}

export async function getGrantEligibilityInput(
  providerId: string,
  db: Queryable = getDbPool(),
): Promise<GrantEligibilityInput | null> {
  const result = await db.query<{
    providerId: string;
    formalizationStatus: "NOT_FORMALIZED" | "IN_PROCESS" | "FORMALIZED";
    createdAt: Date;
    completedBookings: number;
    pointsBalance: number;
    trainingCompleted: number;
    trainingTotal: number;
  }>(
    `SELECT p.id AS "providerId",
            CASE
              WHEN r.status = 'ACTIVE' THEN 'FORMALIZED'
              WHEN r.status = 'IN_PROCESS' THEN 'IN_PROCESS'
              ELSE 'NOT_FORMALIZED'
            END AS "formalizationStatus",
            p.created_at AS "createdAt",
            (SELECT count(*)::int
               FROM bookings b
              WHERE b.provider_id = p.id AND b.status = 'COMPLETED') AS "completedBookings",
            COALESCE((SELECT balance FROM provider_point_balances WHERE provider_id = p.id), 0) AS "pointsBalance",
            (SELECT count(*)::int
               FROM training_modules m
               JOIN provider_training_progress t
                 ON t.module_id = m.id AND t.provider_id = p.id AND t.status = 'DONE'
              WHERE m.active) AS "trainingCompleted",
            (SELECT count(*)::int FROM training_modules m WHERE m.active) AS "trainingTotal"
       FROM providers p
       LEFT JOIN LATERAL (
         SELECT status
           FROM rnt_records
          WHERE provider_id = p.id
          ORDER BY created_at DESC
          LIMIT 1
       ) r ON true
      WHERE p.id = $1`,
    [providerId],
  );

  return result.rows[0] ?? null;
}

export async function getGrantByProvider(
  providerId: string,
): Promise<FormalizationGrant | null> {
  const result = await getDbPool().query<FormalizationGrant>(
    `SELECT ${grantColumns}
       FROM formalization_grants
      WHERE provider_id = $1
      ORDER BY created_at DESC
      LIMIT 1`,
    [providerId],
  );

  return result.rows[0] ?? null;
}

export async function getGrantById(
  grantId: string,
  db: Queryable = getDbPool(),
): Promise<FormalizationGrant | null> {
  const result = await db.query<FormalizationGrant>(
    `SELECT ${grantColumns} FROM formalization_grants WHERE id = $1`,
    [grantId],
  );

  return result.rows[0] ?? null;
}

export async function lockGrant(
  client: PoolClient,
  grantId: string,
): Promise<FormalizationGrant | null> {
  const result = await client.query<FormalizationGrant>(
    `SELECT ${grantColumns}
       FROM formalization_grants
      WHERE id = $1
      FOR UPDATE`,
    [grantId],
  );

  return result.rows[0] ?? null;
}

export async function lockGrantForProvider(
  client: PoolClient,
  providerId: string,
): Promise<FormalizationGrant | null> {
  const result = await client.query<FormalizationGrant>(
    `SELECT ${grantColumns}
       FROM formalization_grants
      WHERE provider_id = $1
      ORDER BY created_at DESC
      LIMIT 1
      FOR UPDATE`,
    [providerId],
  );

  return result.rows[0] ?? null;
}

export async function createGrantRequest(
  client: PoolClient,
  input: {
    providerId: string;
    pointsUsed: number;
    amountCop: number;
  },
): Promise<FormalizationGrant> {
  const result = await client.query<FormalizationGrant>(
    `INSERT INTO formalization_grants (
       provider_id, points_used, amount_cop, status, submitted_at
     )
     VALUES ($1, $2, $3, 'SUBMITTED', now())
     RETURNING ${grantColumns}`,
    [input.providerId, input.pointsUsed, input.amountCop],
  );

  return result.rows[0];
}

export async function resubmitGrantRequest(
  client: PoolClient,
  grantId: string,
  input: { pointsUsed: number; amountCop: number },
): Promise<FormalizationGrant> {
  const result = await client.query<FormalizationGrant>(
    `UPDATE formalization_grants
        SET points_used = $2,
            amount_cop = $3,
            status = 'SUBMITTED',
            requested_at = now(),
            submitted_at = now(),
            reviewed_by = NULL,
            reviewed_at = NULL,
            approved_by = NULL,
            approved_at = NULL,
            paid_at = NULL,
            closed_at = NULL,
            resolution_note = NULL,
            updated_at = now()
      WHERE id = $1
      RETURNING ${grantColumns}`,
    [grantId, input.pointsUsed, input.amountCop],
  );

  return result.rows[0];
}

export async function setGrantStatus(
  client: PoolClient,
  input: {
    grantId: string;
    status: GrantStatus;
    actorUserId: string;
    notes: string | null;
    budgetId?: string | null;
  },
): Promise<FormalizationGrant> {
  const result = await client.query<FormalizationGrant>(
    `UPDATE formalization_grants
        SET status = $2::grant_status,
            reviewed_by = CASE
              WHEN $2::grant_status = 'UNDER_REVIEW' THEN $3
              ELSE reviewed_by
            END,
            reviewed_at = CASE
              WHEN $2::grant_status = 'UNDER_REVIEW' THEN now()
              ELSE reviewed_at
            END,
            approved_by = CASE
              WHEN $2::grant_status = 'APPROVED' THEN $3
              ELSE approved_by
            END,
            approved_at = CASE
              WHEN $2::grant_status = 'APPROVED' THEN now()
              ELSE approved_at
            END,
            paid_at = CASE
              WHEN $2::grant_status = 'PAID' THEN now()
              ELSE paid_at
            END,
            closed_at = CASE
              WHEN $2::grant_status = 'CLOSED' THEN now()
              ELSE closed_at
            END,
            program_budget_id = COALESCE($5, program_budget_id),
            resolution_note = $4,
            updated_at = now()
      WHERE id = $1
      RETURNING ${grantColumns}`,
    [
      input.grantId,
      input.status,
      input.actorUserId,
      input.notes,
      input.budgetId ?? null,
    ],
  );

  return result.rows[0];
}

export async function insertGrantEvent(
  client: PoolClient,
  input: {
    grantId: string;
    eventType: string;
    fromStatus: GrantStatus | null;
    toStatus: GrantStatus;
    actorUserId: string | null;
    reason: string | null;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO formalization_grant_events (
       grant_id, event_type, from_status, to_status, actor_user_id, reason, metadata
     )
     VALUES ($1, $2, $3::grant_status, $4::grant_status, $5, $6, $7::jsonb)`,
    [
      input.grantId,
      input.eventType,
      input.fromStatus,
      input.toStatus,
      input.actorUserId,
      input.reason,
      JSON.stringify(input.metadata ?? {}),
    ],
  );
}

export async function listGrantEvents(
  grantId: string,
): Promise<GrantEvent[]> {
  const result = await getDbPool().query<GrantEvent>(
    `SELECT id,
            grant_id AS "grantId",
            event_type AS "eventType",
            from_status AS "fromStatus",
            to_status AS "toStatus",
            actor_user_id AS "actorUserId",
            reason,
            metadata,
            created_at AS "createdAt"
       FROM formalization_grant_events
      WHERE grant_id = $1
      ORDER BY created_at DESC, id`,
    [grantId],
  );

  return result.rows;
}

export async function getGrantDocuments(
  grantId: string,
): Promise<GrantDocument[]> {
  const result = await getDbPool().query<GrantDocument>(
    `SELECT id,
            storage_key AS "storageKey",
            file_name AS "fileName",
            mime_type AS "mimeType",
            size_bytes AS "sizeBytes",
            created_at AS "createdAt"
       FROM documents
      WHERE entity_type = 'FORMALIZATION_GRANT' AND entity_id = $1
      ORDER BY created_at DESC, id`,
    [grantId],
  );

  return result.rows;
}

export async function listGrants(input: {
  status?: GrantStatus;
  limit: number;
  offset: number;
}): Promise<{ items: GrantWithProvider[]; total: number }> {
  const result = await getDbPool().query<
    GrantWithProvider & { total: string }
  >(
    `SELECT g.id,
            g.provider_id AS "providerId",
            g.reward_id AS "rewardId",
            g.program_budget_id AS "programBudgetId",
            g.points_used AS "pointsUsed",
            g.amount_cop::float8 AS "amountCop",
            g.status,
            g.requested_at AS "requestedAt",
            g.submitted_at AS "submittedAt",
            g.reviewed_by AS "reviewedBy",
            g.reviewed_at AS "reviewedAt",
            g.approved_by AS "approvedBy",
            g.approved_at AS "approvedAt",
            g.paid_at AS "paidAt",
            g.closed_at AS "closedAt",
            g.resolution_note AS "resolutionNote",
            g.created_at AS "createdAt",
            g.updated_at AS "updatedAt",
            p.business_name AS "businessName",
            p.user_id AS "providerUserId",
            n.name AS neighborhood,
            b.code AS "budgetCode",
            COUNT(*) OVER() AS total
       FROM formalization_grants g
       JOIN providers p ON p.id = g.provider_id
       JOIN neighborhoods n ON n.id = p.neighborhood_id
       LEFT JOIN program_budgets b ON b.id = g.program_budget_id
      WHERE ($1::grant_status IS NULL OR g.status = $1::grant_status)
      ORDER BY g.created_at DESC, g.id
      LIMIT $2 OFFSET $3`,
    [input.status ?? null, input.limit, input.offset],
  );

  return {
    total: result.rows[0] ? Number(result.rows[0].total) : 0,
    items: result.rows.map((row) => ({
      id: row.id,
      providerId: row.providerId,
      rewardId: row.rewardId,
      programBudgetId: row.programBudgetId,
      pointsUsed: row.pointsUsed,
      amountCop: row.amountCop,
      status: row.status,
      requestedAt: row.requestedAt,
      submittedAt: row.submittedAt,
      reviewedBy: row.reviewedBy,
      reviewedAt: row.reviewedAt,
      approvedBy: row.approvedBy,
      approvedAt: row.approvedAt,
      paidAt: row.paidAt,
      closedAt: row.closedAt,
      resolutionNote: row.resolutionNote,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      businessName: row.businessName,
      providerUserId: row.providerUserId,
      neighborhood: row.neighborhood,
      budgetCode: row.budgetCode,
    })),
  };
}

export async function listProgramBudgets(): Promise<ProgramBudget[]> {
  const result = await getDbPool().query<ProgramBudget>(
    `SELECT ${budgetColumns}
       FROM program_budgets
      ORDER BY period_start DESC, code`,
  );

  return result.rows;
}

export async function createProgramBudget(
  client: PoolClient,
  input: {
    code: string;
    name: string;
    periodStart: string;
    periodEnd: string;
    amountCop: number;
    active: boolean;
  },
): Promise<ProgramBudget> {
  const result = await client.query<ProgramBudget>(
    `INSERT INTO program_budgets (
       code, name, period_start, period_end, amount_cop, active
     )
     VALUES ($1, $2, $3::date, $4::date, $5, $6)
     RETURNING ${budgetColumns}`,
    [
      input.code,
      input.name,
      input.periodStart,
      input.periodEnd,
      input.amountCop,
      input.active,
    ],
  );

  return result.rows[0];
}

export async function updateProgramBudget(
  client: PoolClient,
  budgetId: string,
  input: {
    name?: string;
    periodStart?: string;
    periodEnd?: string;
    amountCop?: number;
    active?: boolean;
  },
): Promise<ProgramBudget> {
  const assignments: string[] = [];
  const values: unknown[] = [budgetId];

  const push = (column: string, value: unknown) => {
    values.push(value);
    assignments.push(`${column} = $${values.length}`);
  };

  if (input.name !== undefined) push("name", input.name);
  if (input.periodStart !== undefined) push("period_start", input.periodStart);
  if (input.periodEnd !== undefined) push("period_end", input.periodEnd);
  if (input.amountCop !== undefined) push("amount_cop", input.amountCop);
  if (input.active !== undefined) push("active", input.active);

  if (assignments.length === 0) {
    const current = await client.query<ProgramBudget>(
      `SELECT ${budgetColumns} FROM program_budgets WHERE id = $1`,
      [budgetId],
    );
    return current.rows[0];
  }

  const result = await client.query<ProgramBudget>(
    `UPDATE program_budgets
        SET ${assignments.join(", ")}, updated_at = now()
      WHERE id = $1
      RETURNING ${budgetColumns}`,
    values,
  );

  return result.rows[0];
}

export async function findBudgetForGrant(
  client: PoolClient,
  amountCop: number,
  budgetId?: string | null,
): Promise<ProgramBudget | null> {
  const result = await client.query<ProgramBudget>(
    `SELECT ${budgetColumns}
       FROM program_budgets
      WHERE active
        AND ($1::uuid IS NULL OR id = $1::uuid)
        AND now()::date BETWEEN period_start AND period_end
        AND amount_cop - committed_cop - paid_cop >= $2
      ORDER BY period_end, code
      LIMIT 1
      FOR UPDATE`,
    [budgetId ?? null, amountCop],
  );

  return result.rows[0] ?? null;
}

export async function addBudgetCommitment(
  client: PoolClient,
  budgetId: string,
  amountCop: number,
): Promise<void> {
  await client.query(
    `UPDATE program_budgets
        SET committed_cop = committed_cop + $2, updated_at = now()
      WHERE id = $1`,
    [budgetId, amountCop],
  );
}

export async function releaseBudgetCommitment(
  client: PoolClient,
  budgetId: string,
  amountCop: number,
): Promise<void> {
  await client.query(
    `UPDATE program_budgets
        SET committed_cop = GREATEST(committed_cop - $2, 0), updated_at = now()
      WHERE id = $1`,
    [budgetId, amountCop],
  );
}

export async function payBudgetCommitment(
  client: PoolClient,
  budgetId: string,
  amountCop: number,
): Promise<void> {
  await client.query(
    `UPDATE program_budgets
        SET committed_cop = GREATEST(committed_cop - $2, 0),
            paid_cop = paid_cop + $2,
            updated_at = now()
      WHERE id = $1`,
    [budgetId, amountCop],
  );
}

export async function insertBudgetMovement(
  client: PoolClient,
  input: {
    budgetId: string;
    grantId: string;
    movementType: "RESERVE" | "RELEASE" | "PAY";
    amountCop: number;
    actorUserId: string;
    note: string | null;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO budget_movements (
       budget_id, grant_id, movement_type, amount_cop, created_by, note
     )
     VALUES ($1, $2, $3::budget_movement_type, $4, $5, $6)`,
    [
      input.budgetId,
      input.grantId,
      input.movementType,
      input.amountCop,
      input.actorUserId,
      input.note,
    ],
  );
}
