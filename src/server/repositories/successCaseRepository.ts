import "server-only";

import type { PoolClient } from "pg";

import { getDbPool } from "@/server/db";

export interface SuccessCase {
  id: string;
  providerId: string;
  consent: boolean;
  testimonial: string | null;
  beforeAfter: Record<string, unknown>;
  mediaDocumentId: string | null;
  published: boolean;
  createdBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SuccessCaseWithProvider extends SuccessCase {
  businessName: string;
  neighborhood: string;
}

const successCaseSelect = `
  SELECT id,
         provider_id AS "providerId",
         consent,
         testimonial,
         before_after AS "beforeAfter",
         media_document_id AS "mediaDocumentId",
         published,
         created_by AS "createdBy",
         created_at AS "createdAt",
         updated_at AS "updatedAt"
    FROM success_cases
`;

export async function getSuccessCaseByProvider(
  providerId: string,
): Promise<SuccessCase | null> {
  const result = await getDbPool().query<SuccessCase>(
    `${successCaseSelect} WHERE provider_id = $1`,
    [providerId],
  );

  return result.rows[0] ?? null;
}

export async function upsertSuccessCase(
  client: PoolClient,
  input: {
    providerId: string;
    consent: boolean;
    testimonial: string | null;
    beforeAfter: Record<string, unknown>;
    createdBy: string;
  },
): Promise<SuccessCase> {
  const result = await client.query<SuccessCase>(
    `INSERT INTO success_cases (
       provider_id, consent, testimonial, before_after, created_by
     )
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (provider_id) DO UPDATE
       SET consent = EXCLUDED.consent,
           testimonial = EXCLUDED.testimonial,
           before_after = EXCLUDED.before_after,
           published = CASE
             WHEN EXCLUDED.consent THEN success_cases.published
             ELSE false
           END,
           updated_at = now()
     RETURNING id,
               provider_id AS "providerId",
               consent,
               testimonial,
               before_after AS "beforeAfter",
               media_document_id AS "mediaDocumentId",
               published,
               created_by AS "createdBy",
               created_at AS "createdAt",
               updated_at AS "updatedAt"`,
    [
      input.providerId,
      input.consent,
      input.testimonial,
      input.beforeAfter,
      input.createdBy,
    ],
  );

  return result.rows[0];
}

export async function setSuccessCaseDocument(
  client: PoolClient,
  successCaseId: string,
  documentId: string,
): Promise<void> {
  await client.query(
    "UPDATE success_cases SET media_document_id = $2, updated_at = now() WHERE id = $1",
    [successCaseId, documentId],
  );
}

export async function lockSuccessCase(
  client: PoolClient,
  successCaseId: string,
): Promise<SuccessCase | null> {
  const result = await client.query<SuccessCase>(
    `${successCaseSelect} WHERE id = $1 FOR UPDATE`,
    [successCaseId],
  );

  return result.rows[0] ?? null;
}

export async function setSuccessCasePublished(
  client: PoolClient,
  successCaseId: string,
  published: boolean,
): Promise<SuccessCase> {
  const result = await client.query<SuccessCase>(
    `UPDATE success_cases
        SET published = $2, updated_at = now()
      WHERE id = $1
      RETURNING id,
                provider_id AS "providerId",
                consent,
                testimonial,
                before_after AS "beforeAfter",
                media_document_id AS "mediaDocumentId",
                published,
                created_by AS "createdBy",
                created_at AS "createdAt",
                updated_at AS "updatedAt"`,
    [successCaseId, published],
  );

  return result.rows[0];
}

export async function listPublishedSuccessCases(
  limit: number,
  offset: number,
): Promise<{ items: SuccessCaseWithProvider[]; total: number }> {
  const result = await getDbPool().query<
    SuccessCaseWithProvider & { total: string }
  >(
    `SELECT sc.id,
            sc.provider_id AS "providerId",
            sc.consent,
            sc.testimonial,
            sc.before_after AS "beforeAfter",
            sc.media_document_id AS "mediaDocumentId",
            sc.published,
            sc.created_by AS "createdBy",
            sc.created_at AS "createdAt",
            sc.updated_at AS "updatedAt",
            p.business_name AS "businessName",
            n.name AS neighborhood,
            COUNT(*) OVER() AS total
       FROM success_cases sc
       JOIN providers p ON p.id = sc.provider_id
       JOIN neighborhoods n ON n.id = p.neighborhood_id
      WHERE sc.published AND sc.consent
      ORDER BY sc.updated_at DESC, sc.id
      LIMIT $1 OFFSET $2`,
    [limit, offset],
  );

  return {
    total: result.rows[0] ? Number(result.rows[0].total) : 0,
    items: result.rows.map((row) => ({
      id: row.id,
      providerId: row.providerId,
      consent: row.consent,
      testimonial: row.testimonial,
      beforeAfter: row.beforeAfter,
      mediaDocumentId: row.mediaDocumentId,
      published: row.published,
      createdBy: row.createdBy,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      businessName: row.businessName,
      neighborhood: row.neighborhood,
    })),
  };
}

export async function listAdminSuccessCases(input: {
  published?: boolean;
  limit: number;
  offset: number;
}): Promise<{ items: SuccessCaseWithProvider[]; total: number }> {
  const result = await getDbPool().query<
    SuccessCaseWithProvider & { total: string }
  >(
    `SELECT sc.id,
            sc.provider_id AS "providerId",
            sc.consent,
            sc.testimonial,
            sc.before_after AS "beforeAfter",
            sc.media_document_id AS "mediaDocumentId",
            sc.published,
            sc.created_by AS "createdBy",
            sc.created_at AS "createdAt",
            sc.updated_at AS "updatedAt",
            p.business_name AS "businessName",
            n.name AS neighborhood,
            COUNT(*) OVER() AS total
       FROM success_cases sc
       JOIN providers p ON p.id = sc.provider_id
       JOIN neighborhoods n ON n.id = p.neighborhood_id
      WHERE ($1::boolean IS NULL OR sc.published = $1)
      ORDER BY sc.updated_at DESC, sc.id
      LIMIT $2 OFFSET $3`,
    [input.published ?? null, input.limit, input.offset],
  );

  return {
    total: result.rows[0] ? Number(result.rows[0].total) : 0,
    items: result.rows.map((row) => ({
      id: row.id,
      providerId: row.providerId,
      consent: row.consent,
      testimonial: row.testimonial,
      beforeAfter: row.beforeAfter,
      mediaDocumentId: row.mediaDocumentId,
      published: row.published,
      createdBy: row.createdBy,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      businessName: row.businessName,
      neighborhood: row.neighborhood,
    })),
  };
}
