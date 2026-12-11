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
