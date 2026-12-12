import "server-only";

import type { PoolClient } from "pg";

export type SealStatus = "ACTIVE" | "PAUSED" | "REVOKED";
export type SealEventType = "GRANTED" | "PAUSED" | "REACTIVATED" | "REVOKED";

export interface SealRecord {
  id: string;
  providerId: string;
  status: SealStatus;
  shortCode: string;
  grantedAt: Date;
  endedAt: Date | null;
}

export interface LockedSeal extends SealRecord {
  hostId: string;
  businessName: string;
}

const sealSelect = `
  SELECT id,
         provider_id AS "providerId",
         status,
         short_code AS "shortCode",
         granted_at AS "grantedAt",
         ended_at AS "endedAt"
    FROM seals
`;

export async function createSeal(
  client: PoolClient,
  input: { providerId: string; hostId: string; reason: string | null },
): Promise<SealRecord> {
  const inserted = await client.query<SealRecord>(
    `INSERT INTO seals (provider_id, status, granted_by_host_id)
     VALUES ($1, 'ACTIVE'::seal_status, $2)
     RETURNING id,
               provider_id AS "providerId",
               status,
               short_code AS "shortCode",
               granted_at AS "grantedAt",
               ended_at AS "endedAt"`,
    [input.providerId, input.hostId],
  );

  const seal = inserted.rows[0];

  await client.query(
    `INSERT INTO seal_events (seal_id, event_type, from_status, to_status, host_id, reason)
     VALUES ($1, 'GRANTED'::seal_event_type, NULL, 'ACTIVE'::seal_status, $2, $3)`,
    [seal.id, input.hostId, input.reason],
  );

  return seal;
}

export async function lockSeal(
  client: PoolClient,
  sealId: string,
): Promise<LockedSeal | null> {
  const result = await client.query<LockedSeal>(
    `SELECT s.id,
            s.provider_id AS "providerId",
            s.status,
            s.short_code AS "shortCode",
            s.granted_at AS "grantedAt",
            s.ended_at AS "endedAt",
            p.host_id AS "hostId",
            p.business_name AS "businessName"
       FROM seals s
       JOIN providers p ON p.id = s.provider_id
      WHERE s.id = $1
      FOR UPDATE OF s`,
    [sealId],
  );

  return result.rows[0] ?? null;
}

export async function applySealEvent(
  client: PoolClient,
  input: {
    sealId: string;
    eventType: SealEventType;
    fromStatus: SealStatus;
    toStatus: SealStatus;
    hostId: string;
    reason: string | null;
    complaintId: string | null;
  },
): Promise<SealRecord> {
  await client.query(
    `INSERT INTO seal_events (seal_id, event_type, from_status, to_status, host_id, reason, complaint_id)
     VALUES ($1, $2::seal_event_type, $3::seal_status, $4::seal_status, $5, $6, $7)`,
    [
      input.sealId,
      input.eventType,
      input.fromStatus,
      input.toStatus,
      input.hostId,
      input.reason,
      input.complaintId,
    ],
  );

  const result = await client.query<SealRecord>(
    `${sealSelect} WHERE id = $1`,
    [input.sealId],
  );

  return result.rows[0];
}
