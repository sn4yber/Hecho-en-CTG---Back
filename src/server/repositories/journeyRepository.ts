import "server-only";

import type { PoolClient, QueryResult, QueryResultRow } from "pg";

import { getDbPool } from "@/server/db";

interface Queryable {
  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[],
  ): Promise<QueryResult<T>>;
}

export type JourneyStage =
  | "RECOGNIZED"
  | "ACTIVE"
  | "AWARE"
  | "PREPARING"
  | "RNT_UPLOADED"
  | "FORMALIZED"
  | "SUCCESS_CASE";

export type FormalizationStepStatus = "NOT_STARTED" | "IN_PROGRESS" | "DONE";

export type RntStatus =
  | "NOT_VERIFIED"
  | "NOT_REQUIRED"
  | "NO_RNT"
  | "IN_PROCESS"
  | "ACTIVE"
  | "EXPIRED"
  | "SUSPENDED"
  | "REJECTED";

export interface JourneyState {
  providerId: string;
  businessName: string;
  currentStage: JourneyStage | null;
  enteredAt: Date | null;
  rntStatus: RntStatus | null;
  completedBookings: number;
  points: number;
  successCasePublished: boolean;
  stepsDone: number;
  stepsTotal: number;
  ciiuStatus: FormalizationStepStatus | null;
  camaraStatus: FormalizationStepStatus | null;
  rntStepStatus: FormalizationStepStatus | null;
}

export interface ProviderJourney {
  providerId: string;
  stage: JourneyStage;
  enteredAt: Date;
  nextActionCode: string | null;
  nextActionDueAt: Date | null;
  lastNudgeAt: Date | null;
  nudgeCount: number;
  updatedAt: Date;
}

export interface JourneyEvent {
  id: string;
  providerId: string;
  eventType: string;
  fromStage: JourneyStage | null;
  toStage: JourneyStage;
  actorUserId: string | null;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

export interface RntRecord {
  id: string;
  providerId: string;
  rntNumber: string | null;
  status: RntStatus;
  registrationDate: string | null;
  expirationDate: string | null;
  verifiedAt: Date | null;
  verifiedBy: string | null;
  notes: string | null;
  documentId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const journeySelect = `
  SELECT provider_id AS "providerId",
         stage,
         entered_at AS "enteredAt",
         next_action_code AS "nextActionCode",
         next_action_due_at AS "nextActionDueAt",
         last_nudge_at AS "lastNudgeAt",
         nudge_count AS "nudgeCount",
         updated_at AS "updatedAt"
    FROM provider_journey
`;

export async function getJourneyState(
  providerId: string,
  db: Queryable = getDbPool(),
): Promise<JourneyState | null> {
  const result = await db.query<JourneyState>(
    `SELECT p.id AS "providerId",
            p.business_name AS "businessName",
            pj.stage AS "currentStage",
            pj.entered_at AS "enteredAt",
            (SELECT rr.status::text
               FROM rnt_records rr
              WHERE rr.provider_id = p.id
              ORDER BY rr.created_at DESC
              LIMIT 1) AS "rntStatus",
            (SELECT count(*)::int
               FROM bookings b
              WHERE b.provider_id = p.id AND b.status = 'COMPLETED') AS "completedBookings",
            COALESCE((SELECT balance FROM provider_point_balances WHERE provider_id = p.id), 0) AS points,
            EXISTS (SELECT 1 FROM success_cases sc WHERE sc.provider_id = p.id AND sc.published) AS "successCasePublished",
            (SELECT count(*)::int
               FROM provider_formalization_progress fp
              WHERE fp.provider_id = p.id AND fp.status = 'DONE') AS "stepsDone",
            (SELECT count(*)::int FROM formalization_steps) AS "stepsTotal",
            (SELECT fp.status::text
               FROM provider_formalization_progress fp
               JOIN formalization_steps s ON s.id = fp.step_id
              WHERE fp.provider_id = p.id AND s.code = 'CIIU'
              LIMIT 1) AS "ciiuStatus",
            (SELECT fp.status::text
               FROM provider_formalization_progress fp
               JOIN formalization_steps s ON s.id = fp.step_id
              WHERE fp.provider_id = p.id AND s.code = 'CAMARA'
              LIMIT 1) AS "camaraStatus",
            (SELECT fp.status::text
               FROM provider_formalization_progress fp
               JOIN formalization_steps s ON s.id = fp.step_id
              WHERE fp.provider_id = p.id AND s.code = 'RNT'
              LIMIT 1) AS "rntStepStatus"
       FROM providers p
       LEFT JOIN provider_journey pj ON pj.provider_id = p.id
      WHERE p.id = $1`,
    [providerId],
  );

  return result.rows[0] ?? null;
}

export async function getJourney(
  providerId: string,
): Promise<ProviderJourney | null> {
  const result = await getDbPool().query<ProviderJourney>(
    `${journeySelect} WHERE provider_id = $1`,
    [providerId],
  );

  return result.rows[0] ?? null;
}

export async function upsertJourney(
  client: PoolClient,
  input: {
    providerId: string;
    stage: JourneyStage;
    nextActionCode: string | null;
  },
): Promise<ProviderJourney> {
  const result = await client.query<ProviderJourney>(
    `INSERT INTO provider_journey (provider_id, stage, next_action_code)
     VALUES ($1, $2::journey_stage, $3)
     ON CONFLICT (provider_id) DO UPDATE
       SET stage = EXCLUDED.stage,
           next_action_code = EXCLUDED.next_action_code,
           entered_at = CASE
             WHEN provider_journey.stage IS DISTINCT FROM EXCLUDED.stage THEN now()
             ELSE provider_journey.entered_at
           END,
           updated_at = now()
     RETURNING provider_id AS "providerId",
               stage,
               entered_at AS "enteredAt",
               next_action_code AS "nextActionCode",
               next_action_due_at AS "nextActionDueAt",
               last_nudge_at AS "lastNudgeAt",
               nudge_count AS "nudgeCount",
               updated_at AS "updatedAt"`,
    [input.providerId, input.stage, input.nextActionCode],
  );

  return result.rows[0];
}

export async function insertJourneyEvent(
  client: PoolClient,
  input: {
    providerId: string;
    eventType: string;
    fromStage: JourneyStage | null;
    toStage: JourneyStage;
    actorUserId: string | null;
    metadata: Record<string, unknown>;
  },
): Promise<JourneyEvent> {
  const result = await client.query<JourneyEvent>(
    `INSERT INTO journey_events (
       provider_id, event_type, from_stage, to_stage, actor_user_id, metadata
     )
     VALUES ($1, $2, $3::journey_stage, $4::journey_stage, $5, $6)
     RETURNING id,
               provider_id AS "providerId",
               event_type AS "eventType",
               from_stage AS "fromStage",
               to_stage AS "toStage",
               actor_user_id AS "actorUserId",
               metadata,
               created_at AS "createdAt"`,
    [
      input.providerId,
      input.eventType,
      input.fromStage,
      input.toStage,
      input.actorUserId,
      input.metadata,
    ],
  );

  return result.rows[0];
}

export async function listJourneyEvents(
  providerId: string,
  limit = 20,
): Promise<JourneyEvent[]> {
  const result = await getDbPool().query<JourneyEvent>(
    `SELECT id,
            provider_id AS "providerId",
            event_type AS "eventType",
            from_stage AS "fromStage",
            to_stage AS "toStage",
            actor_user_id AS "actorUserId",
            metadata,
            created_at AS "createdAt"
       FROM journey_events
      WHERE provider_id = $1
      ORDER BY created_at DESC, id
      LIMIT $2`,
    [providerId, limit],
  );

  return result.rows;
}

export async function getLatestRntRecord(
  providerId: string,
): Promise<RntRecord | null> {
  const result = await getDbPool().query<RntRecord>(
    `SELECT id,
            provider_id AS "providerId",
            rnt_number AS "rntNumber",
            status,
            to_char(registration_date, 'YYYY-MM-DD') AS "registrationDate",
            to_char(expiration_date, 'YYYY-MM-DD') AS "expirationDate",
            verified_at AS "verifiedAt",
            verified_by AS "verifiedBy",
            notes,
            document_id AS "documentId",
            created_at AS "createdAt",
            updated_at AS "updatedAt"
       FROM rnt_records
      WHERE provider_id = $1
      ORDER BY created_at DESC
      LIMIT 1`,
    [providerId],
  );

  return result.rows[0] ?? null;
}

export async function lockRntRecord(
  client: PoolClient,
  rntId: string,
): Promise<RntRecord | null> {
  const result = await client.query<RntRecord>(
    `SELECT id,
            provider_id AS "providerId",
            rnt_number AS "rntNumber",
            status,
            to_char(registration_date, 'YYYY-MM-DD') AS "registrationDate",
            to_char(expiration_date, 'YYYY-MM-DD') AS "expirationDate",
            verified_at AS "verifiedAt",
            verified_by AS "verifiedBy",
            notes,
            document_id AS "documentId",
            created_at AS "createdAt",
            updated_at AS "updatedAt"
       FROM rnt_records
      WHERE id = $1
      FOR UPDATE`,
    [rntId],
  );

  return result.rows[0] ?? null;
}

export async function createRntRecord(
  client: PoolClient,
  input: {
    providerId: string;
    rntNumber: string | null;
    registrationDate: string | null;
    expirationDate: string | null;
    notes: string | null;
  },
): Promise<RntRecord> {
  const result = await client.query<RntRecord>(
    `INSERT INTO rnt_records (
       provider_id, rnt_number, status, registration_date, expiration_date, notes
     )
     VALUES ($1, $2, 'IN_PROCESS', $3::date, $4::date, $5)
     RETURNING id,
               provider_id AS "providerId",
               rnt_number AS "rntNumber",
               status,
               to_char(registration_date, 'YYYY-MM-DD') AS "registrationDate",
               to_char(expiration_date, 'YYYY-MM-DD') AS "expirationDate",
               verified_at AS "verifiedAt",
               verified_by AS "verifiedBy",
               notes,
               document_id AS "documentId",
               created_at AS "createdAt",
               updated_at AS "updatedAt"`,
    [
      input.providerId,
      input.rntNumber,
      input.registrationDate,
      input.expirationDate,
      input.notes,
    ],
  );

  return result.rows[0];
}

export async function setRntDocument(
  client: PoolClient,
  rntId: string,
  documentId: string,
): Promise<void> {
  await client.query(
    "UPDATE rnt_records SET document_id = $2 WHERE id = $1",
    [rntId, documentId],
  );
}

export async function updateRntStatus(
  client: PoolClient,
  input: {
    rntId: string;
    status: "ACTIVE" | "REJECTED" | "IN_PROCESS";
    verifiedBy: string | null;
    notes: string | null;
  },
): Promise<RntRecord> {
  const result = await client.query<RntRecord>(
    `UPDATE rnt_records
        SET status = $2::rnt_status,
            verified_at = CASE WHEN $2 = 'IN_PROCESS' THEN verified_at ELSE now() END,
            verified_by = CASE WHEN $2 = 'IN_PROCESS' THEN verified_by ELSE $3 END,
            notes = COALESCE($4, notes),
            updated_at = now()
      WHERE id = $1
      RETURNING id,
                provider_id AS "providerId",
                rnt_number AS "rntNumber",
                status,
                to_char(registration_date, 'YYYY-MM-DD') AS "registrationDate",
                to_char(expiration_date, 'YYYY-MM-DD') AS "expirationDate",
                verified_at AS "verifiedAt",
                verified_by AS "verifiedBy",
                notes,
                document_id AS "documentId",
                created_at AS "createdAt",
                updated_at AS "updatedAt"`,
    [input.rntId, input.status, input.verifiedBy, input.notes],
  );

  return result.rows[0];
}

export async function createVerificationEvent(
  client: PoolClient,
  input: {
    entityType: string;
    entityId: string;
    eventType: string;
    status: "PENDING" | "APPROVED" | "REJECTED";
    documentId: string | null;
    verifiedBy: string | null;
    notes: string | null;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO verification_events (
       entity_type, entity_id, event_type, status, document_id, verified_by, notes
     )
     VALUES ($1, $2, $3, $4::verification_status, $5, $6, $7)`,
    [
      input.entityType,
      input.entityId,
      input.eventType,
      input.status,
      input.documentId,
      input.verifiedBy,
      input.notes,
    ],
  );
}

export async function markRntStepDone(
  client: PoolClient,
  providerId: string,
): Promise<void> {
  await client.query(
    `INSERT INTO provider_formalization_progress (
       provider_id, step_id, status, started_at, completed_at
     )
     SELECT $1, s.id, 'DONE', now(), now()
       FROM formalization_steps s
      WHERE s.code IN ('RNT', 'FORMAL')
     ON CONFLICT (provider_id, step_id) DO UPDATE
       SET status = 'DONE',
           started_at = COALESCE(provider_formalization_progress.started_at, now()),
           completed_at = now()`,
    [providerId],
  );
}

export async function listRntRecords(input: {
  status?: RntStatus;
  limit: number;
  offset: number;
}): Promise<{
  items: Array<RntRecord & { businessName: string }>;
  total: number;
}> {
  const result = await getDbPool().query<
    RntRecord & { businessName: string; total: string }
  >(
    `SELECT rr.id,
            rr.provider_id AS "providerId",
            p.business_name AS "businessName",
            rr.rnt_number AS "rntNumber",
            rr.status,
            to_char(rr.registration_date, 'YYYY-MM-DD') AS "registrationDate",
            to_char(rr.expiration_date, 'YYYY-MM-DD') AS "expirationDate",
            rr.verified_at AS "verifiedAt",
            rr.verified_by AS "verifiedBy",
            rr.notes,
            rr.document_id AS "documentId",
            rr.created_at AS "createdAt",
            rr.updated_at AS "updatedAt",
            COUNT(*) OVER() AS total
       FROM rnt_records rr
       JOIN providers p ON p.id = rr.provider_id
      WHERE ($1::rnt_status IS NULL OR rr.status = $1)
      ORDER BY rr.created_at DESC, rr.id
      LIMIT $2 OFFSET $3`,
    [input.status ?? null, input.limit, input.offset],
  );

  return {
    total: result.rows[0] ? Number(result.rows[0].total) : 0,
    items: result.rows.map((row) => ({
      id: row.id,
      providerId: row.providerId,
      businessName: row.businessName,
      rntNumber: row.rntNumber,
      status: row.status,
      registrationDate: row.registrationDate,
      expirationDate: row.expirationDate,
      verifiedAt: row.verifiedAt,
      verifiedBy: row.verifiedBy,
      notes: row.notes,
      documentId: row.documentId,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    })),
  };
}

export async function getJourneyFunnel(): Promise<Record<string, number>> {
  const result = await getDbPool().query<{ stage: string; total: number }>(
    `SELECT stage::text AS stage, count(*)::int AS total
       FROM provider_journey
      GROUP BY stage`,
  );

  const funnel: Record<string, number> = {
    RECOGNIZED: 0,
    ACTIVE: 0,
    AWARE: 0,
    PREPARING: 0,
    RNT_UPLOADED: 0,
    FORMALIZED: 0,
    SUCCESS_CASE: 0,
  };

  for (const row of result.rows) {
    funnel[row.stage] = row.total;
  }

  return funnel;
}
