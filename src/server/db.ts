import "server-only";

import { Pool, type PoolClient } from "pg";

import { getRequiredEnv } from "@/server/config/env";

const globalForPostgres = globalThis as typeof globalThis & {
  postgresPool?: Pool;
};

export function getDbPool(): Pool {
  globalForPostgres.postgresPool ??= new Pool({
    connectionString: getRequiredEnv("DATABASE_URL"),
  });

  return globalForPostgres.postgresPool;
}

export function postgresErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return undefined;
  }

  return typeof error.code === "string" ? error.code : undefined;
}

/**
 * Fija el actor para los triggers de auditoría dentro de una transacción.
 * Debe llamarse después de `BEGIN` y antes de la escritura.
 */
export async function setAuditActor(
  client: PoolClient,
  userId: string,
  role: string,
): Promise<void> {
  await client.query(
    `SELECT set_config('app.current_user_id', $1, true),
            set_config('app.current_role', $2, true)`,
    [userId, role],
  );
}

export async function withTransaction<T>(
  operation: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await getDbPool().connect();

  try {
    await client.query("BEGIN");
    const result = await operation(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      throw new AggregateError(
        [error, rollbackError],
        "Database transaction and rollback both failed",
      );
    }

    throw error;
  } finally {
    client.release();
  }
}
