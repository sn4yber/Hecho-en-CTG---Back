import "server-only";

import type { PoolClient } from "pg";

import { getDbPool } from "@/server/db";

export interface ProviderService {
  id: string;
  providerId: string;
  name: string;
  description: string | null;
  priceCop: number;
  unit: string;
  priceIncludes: string | null;
  priceExcludes: string | null;
  durationMinutes: number | null;
  priceNotes: string | null;
  photoMediaId: string | null;
  photoUrl: string | null;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const serviceColumns = `
  id,
  provider_id AS "providerId",
  name,
  description,
  price_cop::float8 AS "priceCop",
  unit,
  price_includes AS "priceIncludes",
  price_excludes AS "priceExcludes",
  duration_minutes AS "durationMinutes",
  price_notes AS "priceNotes",
  photo_media_id AS "photoMediaId",
  CASE WHEN photo_media_id IS NOT NULL
       THEN '/api/v1/media/' || photo_media_id::text
  END AS "photoUrl",
  active,
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

export async function listProviderServices(
  providerId: string,
  includeInactive = false,
): Promise<ProviderService[]> {
  const result = await getDbPool().query<ProviderService>(
    `SELECT ${serviceColumns}
       FROM provider_services
      WHERE provider_id = $1
        AND ($2::boolean OR active)
      ORDER BY active DESC, name`,
    [providerId, includeInactive],
  );

  return result.rows;
}

export async function listPublicProviderServices(
  providerId: string,
): Promise<ProviderService[]> {
  const result = await getDbPool().query<ProviderService>(
    `SELECT ${serviceColumns}
       FROM provider_services
      WHERE provider_id = $1 AND active
      ORDER BY name`,
    [providerId],
  );

  return result.rows;
}

export async function createProviderService(
  client: PoolClient,
  input: {
    providerId: string;
    name: string;
    description: string | null;
    priceCop: number;
    unit: string;
    priceIncludes: string | null;
    priceExcludes: string | null;
    durationMinutes: number | null;
    priceNotes: string | null;
    active: boolean;
  },
): Promise<ProviderService> {
  const result = await client.query<ProviderService>(
    `INSERT INTO provider_services (
       provider_id, name, description, price_cop, unit,
       price_includes, price_excludes, duration_minutes, price_notes, active
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING ${serviceColumns}`,
    [
      input.providerId,
      input.name,
      input.description,
      input.priceCop,
      input.unit,
      input.priceIncludes,
      input.priceExcludes,
      input.durationMinutes,
      input.priceNotes,
      input.active,
    ],
  );

  return result.rows[0];
}

export async function findProviderService(
  serviceId: string,
  db: PoolClient | ReturnType<typeof getDbPool> = getDbPool(),
): Promise<ProviderService | null> {
  const result = await db.query<ProviderService>(
    `SELECT ${serviceColumns} FROM provider_services WHERE id = $1`,
    [serviceId],
  );

  return result.rows[0] ?? null;
}

export async function lockProviderService(
  client: PoolClient,
  serviceId: string,
): Promise<ProviderService | null> {
  const result = await client.query<ProviderService>(
    `SELECT ${serviceColumns}
       FROM provider_services
      WHERE id = $1
      FOR UPDATE`,
    [serviceId],
  );

  return result.rows[0] ?? null;
}

export async function updateProviderService(
  client: PoolClient,
  serviceId: string,
  input: {
    name?: string;
    description?: string | null;
    priceCop?: number;
    unit?: string;
    priceIncludes?: string | null;
    priceExcludes?: string | null;
    durationMinutes?: number | null;
    priceNotes?: string | null;
    active?: boolean;
  },
): Promise<ProviderService> {
  const assignments: string[] = [];
  const values: unknown[] = [serviceId];

  const push = (column: string, value: unknown) => {
    values.push(value);
    assignments.push(`${column} = $${values.length}`);
  };

  if (input.name !== undefined) push("name", input.name);
  if (input.description !== undefined) push("description", input.description);
  if (input.priceCop !== undefined) push("price_cop", input.priceCop);
  if (input.unit !== undefined) push("unit", input.unit);
  if (input.priceIncludes !== undefined) {
    push("price_includes", input.priceIncludes);
  }
  if (input.priceExcludes !== undefined) {
    push("price_excludes", input.priceExcludes);
  }
  if (input.durationMinutes !== undefined) {
    push("duration_minutes", input.durationMinutes);
  }
  if (input.priceNotes !== undefined) {
    push("price_notes", input.priceNotes);
  }
  if (input.active !== undefined) push("active", input.active);

  if (assignments.length === 0) {
    const current = await findProviderService(serviceId, client);
    return current as ProviderService;
  }

  const result = await client.query<ProviderService>(
    `UPDATE provider_services
        SET ${assignments.join(", ")}, updated_at = now()
      WHERE id = $1
      RETURNING ${serviceColumns}`,
    values,
  );

  return result.rows[0];
}

export async function deactivateProviderService(
  client: PoolClient,
  serviceId: string,
): Promise<ProviderService> {
  return updateProviderService(client, serviceId, { active: false });
}
