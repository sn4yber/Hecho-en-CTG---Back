import "server-only";

import type { PoolClient } from "pg";

import { getDbPool } from "@/server/db";

export type TrainingStatus = "NOT_STARTED" | "IN_PROGRESS" | "DONE";

export interface TrainingModule {
  id: string;
  position: number;
  code: string;
  title: string;
  description: string | null;
  pointsReward: number;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProviderTrainingItem extends TrainingModule {
  status: TrainingStatus;
  startedAt: Date | null;
  completedAt: Date | null;
  evidenceNote: string | null;
  score: number | null;
}

export interface TrainingProgress {
  moduleId: string;
  status: TrainingStatus;
  startedAt: Date | null;
  completedAt: Date | null;
  evidenceNote: string | null;
}

const moduleColumns = `
  id,
  position,
  code,
  title,
  description,
  points_reward AS "pointsReward",
  active,
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

export async function listTrainingModules(
  includeInactive = false,
): Promise<TrainingModule[]> {
  const result = await getDbPool().query<TrainingModule>(
    `SELECT ${moduleColumns}
       FROM training_modules
      WHERE ($1::boolean OR active)
      ORDER BY position`,
    [includeInactive],
  );

  return result.rows;
}

export async function createTrainingModule(
  client: PoolClient,
  input: {
    code: string;
    position: number;
    title: string;
    description: string | null;
    pointsReward: number;
    active: boolean;
  },
): Promise<TrainingModule> {
  const result = await client.query<TrainingModule>(
    `INSERT INTO training_modules (
       code, position, title, description, points_reward, active
     )
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING ${moduleColumns}`,
    [
      input.code,
      input.position,
      input.title,
      input.description,
      input.pointsReward,
      input.active,
    ],
  );

  return result.rows[0];
}

export async function updateTrainingModule(
  client: PoolClient,
  moduleId: string,
  input: {
    code?: string;
    position?: number;
    title?: string;
    description?: string | null;
    pointsReward?: number;
    active?: boolean;
  },
): Promise<TrainingModule> {
  const assignments: string[] = [];
  const values: unknown[] = [moduleId];

  if (input.code !== undefined) {
    values.push(input.code);
    assignments.push(`code = $${values.length}`);
  }
  if (input.position !== undefined) {
    values.push(input.position);
    assignments.push(`position = $${values.length}`);
  }
  if (input.title !== undefined) {
    values.push(input.title);
    assignments.push(`title = $${values.length}`);
  }
  if (input.description !== undefined) {
    values.push(input.description);
    assignments.push(`description = $${values.length}`);
  }
  if (input.pointsReward !== undefined) {
    values.push(input.pointsReward);
    assignments.push(`points_reward = $${values.length}`);
  }
  if (input.active !== undefined) {
    values.push(input.active);
    assignments.push(`active = $${values.length}`);
  }

  if (assignments.length === 0) {
    const current = await client.query<TrainingModule>(
      `SELECT ${moduleColumns} FROM training_modules WHERE id = $1`,
      [moduleId],
    );
    return current.rows[0];
  }

  const result = await client.query<TrainingModule>(
    `UPDATE training_modules
        SET ${assignments.join(", ")}, updated_at = now()
      WHERE id = $1
      RETURNING ${moduleColumns}`,
    values,
  );

  return result.rows[0];
}

export async function findTrainingModule(
  moduleId: string,
): Promise<TrainingModule | null> {
  const result = await getDbPool().query<TrainingModule>(
    `SELECT ${moduleColumns} FROM training_modules WHERE id = $1`,
    [moduleId],
  );

  return result.rows[0] ?? null;
}

export async function listProviderTraining(
  providerId: string,
): Promise<ProviderTrainingItem[]> {
  const result = await getDbPool().query<ProviderTrainingItem>(
    `SELECT m.id,
            m.position,
            m.code,
            m.title,
            m.description,
            m.points_reward AS "pointsReward",
            m.active,
            m.created_at AS "createdAt",
            m.updated_at AS "updatedAt",
            COALESCE(p.status::text, 'NOT_STARTED') AS status,
            p.started_at AS "startedAt",
            p.completed_at AS "completedAt",
            p.evidence_note AS "evidenceNote",
            p.score::float8 AS score
       FROM training_modules m
       LEFT JOIN provider_training_progress p
         ON p.module_id = m.id AND p.provider_id = $1
      WHERE m.active
      ORDER BY m.position`,
    [providerId],
  );

  return result.rows;
}

export async function upsertTrainingProgress(
  client: PoolClient,
  input: {
    providerId: string;
    moduleId: string;
    status: TrainingStatus;
    evidenceNote: string | null;
  },
): Promise<TrainingProgress> {
  const result = await client.query<TrainingProgress>(
    `INSERT INTO provider_training_progress (
       provider_id, module_id, status, started_at, completed_at, evidence_note
     )
     VALUES (
       $1, $2, $3::training_status,
       CASE WHEN $3::training_status <> 'NOT_STARTED' THEN now() END,
       CASE WHEN $3::training_status = 'DONE' THEN now() END,
       $4
     )
     ON CONFLICT (provider_id, module_id) DO UPDATE
       SET status = EXCLUDED.status,
           started_at = CASE
             WHEN EXCLUDED.status = 'NOT_STARTED' THEN NULL
             ELSE COALESCE(provider_training_progress.started_at, now())
           END,
           completed_at = CASE
             WHEN EXCLUDED.status = 'DONE' THEN now()
             ELSE NULL
           END,
           evidence_note = EXCLUDED.evidence_note,
           updated_at = now()
     RETURNING module_id AS "moduleId",
               status,
               started_at AS "startedAt",
               completed_at AS "completedAt",
               evidence_note AS "evidenceNote"`,
    [input.providerId, input.moduleId, input.status, input.evidenceNote],
  );

  return result.rows[0];
}

export async function getTrainingCompletion(providerId: string): Promise<{
  completed: number;
  total: number;
  isComplete: boolean;
}> {
  const result = await getDbPool().query<{
    completed: number;
    total: number;
  }>(
    `SELECT count(*) FILTER (WHERE m.active)::int AS total,
            count(*) FILTER (WHERE m.active AND p.status = 'DONE')::int AS completed
       FROM training_modules m
       LEFT JOIN provider_training_progress p
         ON p.module_id = m.id AND p.provider_id = $1`,
    [providerId],
  );

  const row = result.rows[0];
  return {
    completed: row.completed,
    total: row.total,
    isComplete: row.total === 0 || row.completed === row.total,
  };
}
