import "server-only";

import type { PoolClient } from "pg";

import { getDbPool } from "@/server/db";

export interface OneTimeCodeRecord {
  id: string;
  code: string;
  providerId: string;
  bookingId: string | null;
  kind: "BOOKING" | "WALK_IN";
  status: "UNUSED" | "USED";
  usedAt: Date | null;
  usedByTouristId: string | null;
  usedBySessionId: string | null;
  createdByUserId: string | null;
  createdAt: Date;
}

export interface RedeemableCode extends OneTimeCodeRecord {
  sealId: string | null;
  businessName: string;
}

const codeColumns = `
  id,
  code,
  provider_id AS "providerId",
  booking_id AS "bookingId",
  kind,
  status,
  used_at AS "usedAt",
  used_by_tourist_id AS "usedByTouristId",
  used_by_session_id AS "usedBySessionId",
  created_by_user_id AS "createdByUserId",
  created_at AS "createdAt"
`;

export async function createOneTimeCode(
  client: PoolClient,
  input: {
    code: string;
    providerId: string;
    bookingId: string | null;
    kind: "BOOKING" | "WALK_IN";
    createdByUserId: string | null;
  },
): Promise<OneTimeCodeRecord> {
  const result = await client.query<OneTimeCodeRecord>(
    `INSERT INTO one_time_codes (
       code, provider_id, booking_id, kind, created_by_user_id
     )
     VALUES ($1, $2, $3, $4, $5)
     RETURNING ${codeColumns}`,
    [
      input.code,
      input.providerId,
      input.bookingId,
      input.kind,
      input.createdByUserId,
    ],
  );

  return result.rows[0];
}

export async function findCodeForRedemption(
  client: PoolClient,
  code: string,
): Promise<RedeemableCode | null> {
  const result = await client.query<RedeemableCode>(
    `SELECT otc.id,
            otc.code,
            otc.provider_id AS "providerId",
            otc.booking_id AS "bookingId",
            otc.kind,
            otc.status,
            otc.used_at AS "usedAt",
            otc.used_by_tourist_id AS "usedByTouristId",
            otc.used_by_session_id AS "usedBySessionId",
            otc.created_by_user_id AS "createdByUserId",
            otc.created_at AS "createdAt",
            s.id AS "sealId",
            p.business_name AS "businessName"
       FROM one_time_codes otc
       JOIN providers p ON p.id = otc.provider_id
       LEFT JOIN seals s ON s.provider_id = p.id AND s.status = 'ACTIVE'
      WHERE upper(otc.code) = upper($1)
      FOR UPDATE OF otc`,
    [code],
  );

  return result.rows[0] ?? null;
}

export async function consumeOneTimeCode(
  client: PoolClient,
  input: {
    codeId: string;
    touristId: string | null;
    sessionId: string | null;
  },
): Promise<OneTimeCodeRecord> {
  const result = await client.query<OneTimeCodeRecord>(
    `UPDATE one_time_codes
        SET status = 'USED',
            used_at = now(),
            used_by_tourist_id = $2,
            used_by_session_id = $3
      WHERE id = $1 AND status = 'UNUSED'
      RETURNING ${codeColumns}`,
    [input.codeId, input.touristId, input.sessionId],
  );

  return result.rows[0];
}

export async function findLatestCodeForBooking(
  bookingId: string,
): Promise<OneTimeCodeRecord | null> {
  const result = await getDbPool().query<OneTimeCodeRecord>(
    `SELECT ${codeColumns}
       FROM one_time_codes
      WHERE booking_id = $1
      ORDER BY created_at DESC
      LIMIT 1`,
    [bookingId],
  );

  return result.rows[0] ?? null;
}
