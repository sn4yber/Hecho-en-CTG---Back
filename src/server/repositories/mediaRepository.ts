import "server-only";

import type { PoolClient } from "pg";

import { getDbPool } from "@/server/db";

export type MediaVisibility = "PUBLIC" | "PRIVATE";

export interface MediaRecord {
  id: string;
  ownerUserId: string | null;
  entityType: string;
  entityId: string | null;
  storageDriver: string;
  storageKey: string;
  originalName: string | null;
  mimeType: string;
  sizeBytes: number;
  visibility: MediaVisibility;
  createdAt: Date;
  updatedAt: Date;
}

const mediaColumns = `
  id,
  owner_user_id AS "ownerUserId",
  entity_type AS "entityType",
  entity_id AS "entityId",
  storage_driver AS "storageDriver",
  storage_key AS "storageKey",
  original_name AS "originalName",
  mime_type AS "mimeType",
  size_bytes::float8 AS "sizeBytes",
  visibility,
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

export async function createMedia(
  client: PoolClient,
  input: {
    ownerUserId: string;
    entityType: string;
    entityId: string;
    storageKey: string;
    originalName: string | null;
    mimeType: string;
    sizeBytes: number;
    visibility: MediaVisibility;
  },
): Promise<MediaRecord> {
  const result = await client.query<MediaRecord>(
    `INSERT INTO media (
       owner_user_id, entity_type, entity_id, storage_key, original_name,
       mime_type, size_bytes, visibility
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING ${mediaColumns}`,
    [
      input.ownerUserId,
      input.entityType,
      input.entityId,
      input.storageKey,
      input.originalName,
      input.mimeType,
      input.sizeBytes,
      input.visibility,
    ],
  );

  return result.rows[0];
}

export async function getMediaById(
  mediaId: string,
  db: PoolClient | ReturnType<typeof getDbPool> = getDbPool(),
): Promise<MediaRecord | null> {
  const result = await db.query<MediaRecord>(
    `SELECT ${mediaColumns} FROM media WHERE id = $1`,
    [mediaId],
  );

  return result.rows[0] ?? null;
}

export async function deleteMediaRecord(
  client: PoolClient,
  mediaId: string,
): Promise<void> {
  await client.query("DELETE FROM media WHERE id = $1", [mediaId]);
}

export async function clearMediaReferences(
  client: PoolClient,
  mediaId: string,
): Promise<void> {
  await client.query(
    "UPDATE providers SET photo_media_id = NULL, updated_at = now() WHERE photo_media_id = $1",
    [mediaId],
  );
  await client.query(
    "UPDATE providers SET price_list_media_id = NULL, updated_at = now() WHERE price_list_media_id = $1",
    [mediaId],
  );
  await client.query(
    "UPDATE tourists SET photo_media_id = NULL, updated_at = now() WHERE photo_media_id = $1",
    [mediaId],
  );
  await client.query(
    "UPDATE provider_services SET photo_media_id = NULL, updated_at = now() WHERE photo_media_id = $1",
    [mediaId],
  );
  await client.query(
    "UPDATE bookings SET receipt_media_id = NULL WHERE receipt_media_id = $1",
    [mediaId],
  );
}

export async function setProviderPhoto(
  client: PoolClient,
  providerId: string,
  mediaId: string,
): Promise<void> {
  await client.query(
    "UPDATE providers SET photo_media_id = $2, updated_at = now() WHERE id = $1",
    [providerId, mediaId],
  );
}

export async function setProviderPriceList(
  client: PoolClient,
  providerId: string,
  mediaId: string,
): Promise<void> {
  await client.query(
    "UPDATE providers SET price_list_media_id = $2, updated_at = now() WHERE id = $1",
    [providerId, mediaId],
  );
}

export async function setTouristPhoto(
  client: PoolClient,
  touristId: string,
  mediaId: string,
): Promise<void> {
  await client.query(
    "UPDATE tourists SET photo_media_id = $2, updated_at = now() WHERE id = $1",
    [touristId, mediaId],
  );
}

export async function setServicePhoto(
  client: PoolClient,
  serviceId: string,
  mediaId: string,
): Promise<void> {
  await client.query(
    "UPDATE provider_services SET photo_media_id = $2, updated_at = now() WHERE id = $1",
    [serviceId, mediaId],
  );
}

export async function setBookingReceipt(
  client: PoolClient,
  bookingId: string,
  mediaId: string,
): Promise<void> {
  await client.query(
    "UPDATE bookings SET receipt_media_id = $2 WHERE id = $1",
    [bookingId, mediaId],
  );
}
