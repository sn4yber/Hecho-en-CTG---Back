import "server-only";

import type { PoolClient } from "pg";

export interface DocumentInput {
  ownerUserId: string;
  entityType: string;
  entityId: string;
  storageKey: string;
  fileName: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
}

export async function createDocument(
  client: PoolClient,
  input: DocumentInput,
): Promise<string> {
  const result = await client.query<{ id: string }>(
    `INSERT INTO documents (
       owner_user_id, entity_type, entity_id, storage_key, file_name,
       mime_type, size_bytes, is_private, uploaded_by
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, true, $1)
     RETURNING id`,
    [
      input.ownerUserId,
      input.entityType,
      input.entityId,
      input.storageKey,
      input.fileName,
      input.mimeType,
      input.sizeBytes,
    ],
  );

  return result.rows[0].id;
}
