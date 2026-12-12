import "server-only";

import type { PoolClient } from "pg";

import { getDbPool } from "@/server/db";
import type { SealStatus } from "@/server/repositories/sealRepository";

export type ComplaintStatus = "OPEN" | "UPHELD" | "DISMISSED";

export interface ComplaintSeal {
  id: string;
  providerId: string;
  hostId: string;
  status: SealStatus;
  businessName: string;
}

export interface ComplaintRecord {
  id: string;
  sealId: string;
  description: string;
  status: ComplaintStatus;
  openedAt: Date;
  resolvedAt: Date | null;
  resolutionNote: string | null;
}

export interface LockedComplaint {
  id: string;
  sealId: string;
  providerId: string;
  providerHostId: string;
  status: ComplaintStatus;
}

export async function findSealForComplaint(input: {
  sealId?: string;
  shortCode?: string;
}): Promise<ComplaintSeal | null> {
  const result = await getDbPool().query<ComplaintSeal>(
    `SELECT s.id,
            s.provider_id AS "providerId",
            p.host_id AS "hostId",
            s.status,
            p.business_name AS "businessName"
       FROM seals s
       JOIN providers p ON p.id = s.provider_id
      WHERE ($1::uuid IS NOT NULL AND s.id = $1)
         OR ($1::uuid IS NULL AND $2::text IS NOT NULL AND s.short_code = $2)
      LIMIT 1`,
    [input.sealId ?? null, input.shortCode ?? null],
  );

  return result.rows[0] ?? null;
}

export async function insertComplaint(
  client: PoolClient,
  input: { sealId: string; touristId: string | null; description: string },
): Promise<ComplaintRecord> {
  const result = await client.query<ComplaintRecord>(
    `INSERT INTO complaints (seal_id, tourist_id, description)
     VALUES ($1, $2, $3)
     RETURNING id,
               seal_id AS "sealId",
               description,
               status,
               opened_at AS "openedAt",
               resolved_at AS "resolvedAt",
               resolution_note AS "resolutionNote"`,
    [input.sealId, input.touristId, input.description],
  );

  return result.rows[0];
}

export async function lockComplaintForHost(
  client: PoolClient,
  complaintId: string,
): Promise<LockedComplaint | null> {
  const result = await client.query<LockedComplaint>(
    `SELECT c.id,
            c.seal_id AS "sealId",
            s.provider_id AS "providerId",
            p.host_id AS "providerHostId",
            c.status
       FROM complaints c
       JOIN seals s ON s.id = c.seal_id
       JOIN providers p ON p.id = s.provider_id
      WHERE c.id = $1
      FOR UPDATE OF c`,
    [complaintId],
  );

  return result.rows[0] ?? null;
}

export async function resolveComplaint(
  client: PoolClient,
  input: {
    complaintId: string;
    hostId: string;
    status: "UPHELD" | "DISMISSED";
    resolutionNote: string | null;
  },
): Promise<ComplaintRecord> {
  const result = await client.query<ComplaintRecord>(
    `UPDATE complaints
        SET status = $2::complaint_status,
            resolved_by_host_id = $3,
            resolved_at = now(),
            resolution_note = $4
      WHERE id = $1
      RETURNING id,
                seal_id AS "sealId",
                description,
                status,
                opened_at AS "openedAt",
                resolved_at AS "resolvedAt",
                resolution_note AS "resolutionNote"`,
    [input.complaintId, input.status, input.hostId, input.resolutionNote],
  );

  return result.rows[0];
}

export async function findOpenComplaintForSeal(
  client: PoolClient,
  complaintId: string,
  sealId: string,
): Promise<boolean> {
  const result = await client.query(
    `SELECT 1
       FROM complaints
      WHERE id = $1
        AND seal_id = $2
        AND status = 'OPEN'
      FOR UPDATE`,
    [complaintId, sealId],
  );

  return (result.rowCount ?? 0) > 0;
}
