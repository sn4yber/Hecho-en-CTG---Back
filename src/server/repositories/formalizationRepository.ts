import "server-only";

import type { PoolClient } from "pg";

import { getDbPool } from "@/server/db";

export type FormalizationStatus = "NOT_STARTED" | "IN_PROGRESS" | "DONE";

export interface FormalizationStep {
  id: string;
  position: number;
  code: string;
  title: string;
  description: string | null;
  requiresStepId: string | null;
  estimatedCostCop: number | null;
  estimatedDays: number | null;
}

export interface ProviderFormalizationStep extends FormalizationStep {
  status: FormalizationStatus;
  startedAt: Date | null;
  completedAt: Date | null;
  evidenceNote: string | null;
}

export interface FormalizationProgress {
  stepId: string;
  status: FormalizationStatus;
  startedAt: Date | null;
  completedAt: Date | null;
  evidenceNote: string | null;
}

interface StepRow {
  id: string;
  position: number;
  code: string;
  title: string;
  description: string | null;
  requiresStepId: string | null;
  estimatedCostCop: string | null;
  estimatedDays: number | null;
}

function mapStep(row: StepRow): FormalizationStep {
  return {
    id: row.id,
    position: row.position,
    code: row.code,
    title: row.title,
    description: row.description,
    requiresStepId: row.requiresStepId,
    estimatedCostCop:
      row.estimatedCostCop === null ? null : Number(row.estimatedCostCop),
    estimatedDays: row.estimatedDays,
  };
}

const stepSelect = `
  SELECT id,
         position,
         code,
         title,
         description,
         requires_step_id AS "requiresStepId",
         estimated_cost_cop AS "estimatedCostCop",
         estimated_days AS "estimatedDays"
    FROM formalization_steps
`;

export async function listFormalizationSteps(): Promise<FormalizationStep[]> {
  const result = await getDbPool().query<StepRow>(
    `${stepSelect} ORDER BY position`,
  );

  return result.rows.map(mapStep);
}

export async function listProviderFormalization(
  providerId: string,
): Promise<ProviderFormalizationStep[]> {
  const result = await getDbPool().query<
    StepRow & {
      status: FormalizationStatus;
      startedAt: Date | null;
      completedAt: Date | null;
      evidenceNote: string | null;
    }
  >(
    `SELECT s.id,
            s.position,
            s.code,
            s.title,
            s.description,
            s.requires_step_id AS "requiresStepId",
            s.estimated_cost_cop AS "estimatedCostCop",
            s.estimated_days AS "estimatedDays",
            COALESCE(p.status, 'NOT_STARTED') AS status,
            p.started_at AS "startedAt",
            p.completed_at AS "completedAt",
            p.evidence_note AS "evidenceNote"
       FROM formalization_steps s
       LEFT JOIN provider_formalization_progress p
         ON p.step_id = s.id AND p.provider_id = $1
      ORDER BY s.position`,
    [providerId],
  );

  return result.rows.map((row) => ({
    ...mapStep(row),
    status: row.status,
    startedAt: row.startedAt,
    completedAt: row.completedAt,
    evidenceNote: row.evidenceNote,
  }));
}

export async function findFormalizationStep(
  stepId: string,
): Promise<FormalizationStep | null> {
  const result = await getDbPool().query<StepRow>(
    `${stepSelect} WHERE id = $1`,
    [stepId],
  );

  const row = result.rows[0];
  return row ? mapStep(row) : null;
}

export async function getFormalizationStatus(
  providerId: string,
  stepId: string,
): Promise<FormalizationStatus | null> {
  const result = await getDbPool().query<{ status: FormalizationStatus }>(
    `SELECT status
       FROM provider_formalization_progress
      WHERE provider_id = $1 AND step_id = $2`,
    [providerId, stepId],
  );

  return result.rows[0]?.status ?? null;
}

export async function upsertFormalizationProgress(
  client: PoolClient,
  input: {
    providerId: string;
    stepId: string;
    status: FormalizationStatus;
    evidenceNote: string | null;
  },
): Promise<FormalizationProgress> {
  const result = await client.query<FormalizationProgress>(
    `INSERT INTO provider_formalization_progress (
       provider_id, step_id, status, started_at, completed_at, evidence_note
     )
     VALUES (
       $1, $2, $3::formalization_status,
       CASE WHEN $3::formalization_status <> 'NOT_STARTED' THEN now() END,
       CASE WHEN $3::formalization_status = 'DONE' THEN now() END,
       $4
     )
     ON CONFLICT (provider_id, step_id) DO UPDATE
       SET status = EXCLUDED.status,
           started_at = CASE
             WHEN EXCLUDED.status = 'NOT_STARTED' THEN NULL
             ELSE COALESCE(provider_formalization_progress.started_at, now())
           END,
           completed_at = CASE
             WHEN EXCLUDED.status = 'DONE' THEN now()
             ELSE NULL
           END,
           evidence_note = EXCLUDED.evidence_note
     RETURNING step_id AS "stepId",
               status,
               started_at AS "startedAt",
               completed_at AS "completedAt",
               evidence_note AS "evidenceNote"`,
    [input.providerId, input.stepId, input.status, input.evidenceNote],
  );

  return result.rows[0];
}
