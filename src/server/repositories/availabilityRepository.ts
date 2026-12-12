import "server-only";

import type { PoolClient } from "pg";

import { getDbPool } from "@/server/db";

export interface AvailabilityWindow {
  id: string;
  providerId: string;
  weekday: number;
  startTime: string;
  endTime: string;
  capacity: number;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface BlackoutDate {
  id: string;
  providerId: string;
  date: string;
  reason: string | null;
  createdAt: Date;
}

export interface AvailabilityForDate {
  configured: boolean;
  blackout: boolean;
  available: boolean;
  windows: AvailabilityWindow[];
}

const availabilityColumns = `
  id,
  provider_id AS "providerId",
  weekday,
  to_char(start_time, 'HH24:MI') AS "startTime",
  to_char(end_time, 'HH24:MI') AS "endTime",
  capacity,
  active,
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

const blackoutColumns = `
  id,
  provider_id AS "providerId",
  date::text AS "date",
  reason,
  created_at AS "createdAt"
`;

export async function listAvailability(
  providerId: string,
  includeInactive = false,
): Promise<AvailabilityWindow[]> {
  const result = await getDbPool().query<AvailabilityWindow>(
    `SELECT ${availabilityColumns}
       FROM provider_availability
      WHERE provider_id = $1
        AND ($2::boolean OR active)
      ORDER BY weekday, start_time`,
    [providerId, includeInactive],
  );

  return result.rows;
}

export async function listBlackoutDates(
  providerId: string,
): Promise<BlackoutDate[]> {
  const result = await getDbPool().query<BlackoutDate>(
    `SELECT ${blackoutColumns}
       FROM provider_blackout_dates
      WHERE provider_id = $1 AND date >= now()::date
      ORDER BY date`,
    [providerId],
  );

  return result.rows;
}

export async function createAvailability(
  client: PoolClient,
  input: {
    providerId: string;
    weekday: number;
    startTime: string;
    endTime: string;
    capacity: number;
    active: boolean;
  },
): Promise<AvailabilityWindow> {
  const result = await client.query<AvailabilityWindow>(
    `INSERT INTO provider_availability (
       provider_id, weekday, start_time, end_time, capacity, active
     )
     VALUES ($1, $2, $3::time, $4::time, $5, $6)
     RETURNING ${availabilityColumns}`,
    [
      input.providerId,
      input.weekday,
      input.startTime,
      input.endTime,
      input.capacity,
      input.active,
    ],
  );

  return result.rows[0];
}

export async function lockAvailability(
  client: PoolClient,
  availabilityId: string,
): Promise<AvailabilityWindow | null> {
  const result = await client.query<AvailabilityWindow>(
    `SELECT ${availabilityColumns}
       FROM provider_availability
      WHERE id = $1
      FOR UPDATE`,
    [availabilityId],
  );

  return result.rows[0] ?? null;
}

export async function updateAvailability(
  client: PoolClient,
  availabilityId: string,
  input: {
    weekday?: number;
    startTime?: string;
    endTime?: string;
    capacity?: number;
    active?: boolean;
  },
): Promise<AvailabilityWindow> {
  const assignments: string[] = [];
  const values: unknown[] = [availabilityId];

  const push = (column: string, value: unknown, cast?: string) => {
    values.push(value);
    assignments.push(
      `${column} = $${values.length}${cast ? `::${cast}` : ""}`,
    );
  };

  if (input.weekday !== undefined) push("weekday", input.weekday);
  if (input.startTime !== undefined) push("start_time", input.startTime, "time");
  if (input.endTime !== undefined) push("end_time", input.endTime, "time");
  if (input.capacity !== undefined) push("capacity", input.capacity);
  if (input.active !== undefined) push("active", input.active);

  if (assignments.length === 0) {
    const current = await lockAvailability(client, availabilityId);
    return current as AvailabilityWindow;
  }

  const result = await client.query<AvailabilityWindow>(
    `UPDATE provider_availability
        SET ${assignments.join(", ")}, updated_at = now()
      WHERE id = $1
      RETURNING ${availabilityColumns}`,
    values,
  );

  return result.rows[0];
}

export async function deleteAvailability(
  client: PoolClient,
  availabilityId: string,
): Promise<AvailabilityWindow> {
  const result = await client.query<AvailabilityWindow>(
    `DELETE FROM provider_availability
      WHERE id = $1
      RETURNING ${availabilityColumns}`,
    [availabilityId],
  );

  return result.rows[0];
}

export async function createBlackoutDate(
  client: PoolClient,
  input: {
    providerId: string;
    date: string;
    reason: string | null;
  },
): Promise<BlackoutDate> {
  const result = await client.query<BlackoutDate>(
    `INSERT INTO provider_blackout_dates (provider_id, date, reason)
     VALUES ($1, $2::date, $3)
     RETURNING ${blackoutColumns}`,
    [input.providerId, input.date, input.reason],
  );

  return result.rows[0];
}

export async function findBlackoutDate(
  providerId: string,
  blackoutId: string,
): Promise<BlackoutDate | null> {
  const result = await getDbPool().query<BlackoutDate>(
    `SELECT ${blackoutColumns}
       FROM provider_blackout_dates
      WHERE id = $1 AND provider_id = $2`,
    [blackoutId, providerId],
  );

  return result.rows[0] ?? null;
}

export async function deleteBlackoutDate(
  client: PoolClient,
  blackoutId: string,
): Promise<BlackoutDate> {
  const result = await client.query<BlackoutDate>(
    `DELETE FROM provider_blackout_dates
      WHERE id = $1
      RETURNING ${blackoutColumns}`,
    [blackoutId],
  );

  return result.rows[0];
}

export async function getAvailabilityForDate(
  providerId: string,
  date: string,
): Promise<AvailabilityForDate> {
  const [configuredResult, blackoutResult, windowsResult] = await Promise.all([
    getDbPool().query<{ configured: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM provider_availability
          WHERE provider_id = $1 AND active
       ) AS configured`,
      [providerId],
    ),
    getDbPool().query<{ blackout: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM provider_blackout_dates
          WHERE provider_id = $1 AND date = $2::date
       ) AS blackout`,
      [providerId, date],
    ),
    getDbPool().query<AvailabilityWindow>(
      `SELECT ${availabilityColumns}
         FROM provider_availability
        WHERE provider_id = $1
          AND active
          AND weekday = EXTRACT(DOW FROM $2::date)::int
        ORDER BY start_time`,
      [providerId, date],
    ),
  ]);

  const configured = configuredResult.rows[0]?.configured ?? false;
  const blackout = blackoutResult.rows[0]?.blackout ?? false;
  const windows = windowsResult.rows;
  const available = !configured || (!blackout && windows.length > 0);

  return { configured, blackout, available, windows };
}
