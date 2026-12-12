import "server-only";

import type { PoolClient } from "pg";

import { getDbPool } from "@/server/db";

export type ConversationStatus = "OPEN" | "CLOSED";

export interface ConversationRecord {
  id: string;
  touristId: string;
  providerId: string;
  status: ConversationStatus;
  providerFirstResponseAt: Date | null;
  lastMessageAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ConversationListItem extends ConversationRecord {
  businessName: string;
  neighborhood: string;
  shortCode: string | null;
  touristName?: string;
  lastMessage: string | null;
}

export interface MessageRecord {
  id: string;
  conversationId: string;
  senderUserId: string;
  content: string;
  createdAt: Date;
}

export interface LockedConversation extends ConversationRecord {
  touristUserId: string;
  providerUserId: string;
}

const conversationColumns = `
  id,
  tourist_id AS "touristId",
  provider_id AS "providerId",
  status,
  provider_first_response_at AS "providerFirstResponseAt",
  last_message_at AS "lastMessageAt",
  created_at AS "createdAt",
  updated_at AS "updatedAt"
`;

export async function getOpenConversationForPair(
  client: PoolClient,
  touristId: string,
  providerId: string,
): Promise<ConversationRecord | null> {
  const result = await client.query<ConversationRecord>(
    `SELECT ${conversationColumns}
       FROM conversations
      WHERE tourist_id = $1 AND provider_id = $2 AND status = 'OPEN'
      LIMIT 1`,
    [touristId, providerId],
  );

  return result.rows[0] ?? null;
}

export async function startConversation(
  client: PoolClient,
  touristId: string,
  providerId: string,
): Promise<{ conversation: ConversationRecord; created: boolean }> {
  const inserted = await client.query<ConversationRecord>(
    `INSERT INTO conversations (tourist_id, provider_id)
     VALUES ($1, $2)
     ON CONFLICT (tourist_id, provider_id) WHERE status = 'OPEN' DO NOTHING
     RETURNING ${conversationColumns}`,
    [touristId, providerId],
  );

  if (inserted.rows[0]) {
    return { conversation: inserted.rows[0], created: true };
  }

  const existing = await getOpenConversationForPair(client, touristId, providerId);
  if (!existing) {
    throw new Error("No se pudo abrir la conversación");
  }

  return { conversation: existing, created: false };
}

export async function listTouristConversations(
  touristId: string,
  input: { status?: ConversationStatus; limit: number; offset: number },
): Promise<{ items: ConversationListItem[]; total: number }> {
  const result = await getDbPool().query<
    ConversationListItem & { total: string }
  >(
    `SELECT c.id,
            c.tourist_id AS "touristId",
            c.provider_id AS "providerId",
            c.status,
            c.provider_first_response_at AS "providerFirstResponseAt",
            c.last_message_at AS "lastMessageAt",
            c.created_at AS "createdAt",
            c.updated_at AS "updatedAt",
            p.business_name AS "businessName",
            n.name AS neighborhood,
            s.short_code AS "shortCode",
            (SELECT m.content
               FROM messages m
              WHERE m.conversation_id = c.id
              ORDER BY m.created_at DESC, m.id DESC
              LIMIT 1) AS "lastMessage",
            COUNT(*) OVER() AS total
       FROM conversations c
       JOIN providers p ON p.id = c.provider_id
       JOIN neighborhoods n ON n.id = p.neighborhood_id
       LEFT JOIN seals s ON s.provider_id = p.id AND s.status = 'ACTIVE'
      WHERE c.tourist_id = $1
        AND ($2::conversation_status IS NULL OR c.status = $2::conversation_status)
      ORDER BY COALESCE(c.last_message_at, c.created_at) DESC, c.id
      LIMIT $3 OFFSET $4`,
    [touristId, input.status ?? null, input.limit, input.offset],
  );

  return {
    total: result.rows[0] ? Number(result.rows[0].total) : 0,
    items: result.rows,
  };
}

export async function listProviderConversations(
  providerId: string,
  input: { status?: ConversationStatus; limit: number; offset: number },
): Promise<{ items: ConversationListItem[]; total: number }> {
  const result = await getDbPool().query<
    ConversationListItem & { total: string }
  >(
    `SELECT c.id,
            c.tourist_id AS "touristId",
            c.provider_id AS "providerId",
            c.status,
            c.provider_first_response_at AS "providerFirstResponseAt",
            c.last_message_at AS "lastMessageAt",
            c.created_at AS "createdAt",
            c.updated_at AS "updatedAt",
            p.business_name AS "businessName",
            n.name AS neighborhood,
            NULL::text AS "shortCode",
            COALESCE(NULLIF(split_part(t.display_name, ' ', 1), ''), 'Turista') AS "touristName",
            (SELECT m.content
               FROM messages m
              WHERE m.conversation_id = c.id
              ORDER BY m.created_at DESC, m.id DESC
              LIMIT 1) AS "lastMessage",
            COUNT(*) OVER() AS total
       FROM conversations c
       JOIN providers p ON p.id = c.provider_id
       JOIN neighborhoods n ON n.id = p.neighborhood_id
       JOIN tourists t ON t.id = c.tourist_id
      WHERE c.provider_id = $1
        AND ($2::conversation_status IS NULL OR c.status = $2::conversation_status)
      ORDER BY COALESCE(c.last_message_at, c.created_at) DESC, c.id
      LIMIT $3 OFFSET $4`,
    [providerId, input.status ?? null, input.limit, input.offset],
  );

  return {
    total: result.rows[0] ? Number(result.rows[0].total) : 0,
    items: result.rows,
  };
}

export async function getConversationForTourist(
  conversationId: string,
  touristId: string,
): Promise<ConversationListItem | null> {
  const result = await getDbPool().query<ConversationListItem>(
    `SELECT c.id,
            c.tourist_id AS "touristId",
            c.provider_id AS "providerId",
            c.status,
            c.provider_first_response_at AS "providerFirstResponseAt",
            c.last_message_at AS "lastMessageAt",
            c.created_at AS "createdAt",
            c.updated_at AS "updatedAt",
            p.business_name AS "businessName",
            n.name AS neighborhood,
            s.short_code AS "shortCode",
            (SELECT m.content
               FROM messages m
              WHERE m.conversation_id = c.id
              ORDER BY m.created_at DESC, m.id DESC
              LIMIT 1) AS "lastMessage"
       FROM conversations c
       JOIN providers p ON p.id = c.provider_id
       JOIN neighborhoods n ON n.id = p.neighborhood_id
       LEFT JOIN seals s ON s.provider_id = p.id AND s.status = 'ACTIVE'
      WHERE c.id = $1 AND c.tourist_id = $2`,
    [conversationId, touristId],
  );

  return result.rows[0] ?? null;
}

export async function getConversationForProvider(
  conversationId: string,
  providerId: string,
): Promise<ConversationListItem | null> {
  const result = await getDbPool().query<ConversationListItem>(
    `SELECT c.id,
            c.tourist_id AS "touristId",
            c.provider_id AS "providerId",
            c.status,
            c.provider_first_response_at AS "providerFirstResponseAt",
            c.last_message_at AS "lastMessageAt",
            c.created_at AS "createdAt",
            c.updated_at AS "updatedAt",
            p.business_name AS "businessName",
            n.name AS neighborhood,
            NULL::text AS "shortCode",
            COALESCE(NULLIF(split_part(t.display_name, ' ', 1), ''), 'Turista') AS "touristName",
            (SELECT m.content
               FROM messages m
              WHERE m.conversation_id = c.id
              ORDER BY m.created_at DESC, m.id DESC
              LIMIT 1) AS "lastMessage"
       FROM conversations c
       JOIN providers p ON p.id = c.provider_id
       JOIN neighborhoods n ON n.id = p.neighborhood_id
       JOIN tourists t ON t.id = c.tourist_id
      WHERE c.id = $1 AND c.provider_id = $2`,
    [conversationId, providerId],
  );

  return result.rows[0] ?? null;
}

export async function lockConversation(
  client: PoolClient,
  conversationId: string,
): Promise<LockedConversation | null> {
  const result = await client.query<LockedConversation>(
    `SELECT c.id,
            c.tourist_id AS "touristId",
            c.provider_id AS "providerId",
            c.status,
            c.provider_first_response_at AS "providerFirstResponseAt",
            c.last_message_at AS "lastMessageAt",
            c.created_at AS "createdAt",
            c.updated_at AS "updatedAt",
            t.user_id AS "touristUserId",
            p.user_id AS "providerUserId"
       FROM conversations c
       JOIN tourists t ON t.id = c.tourist_id
       JOIN providers p ON p.id = c.provider_id
      WHERE c.id = $1
      FOR UPDATE OF c`,
    [conversationId],
  );

  return result.rows[0] ?? null;
}

export async function insertMessage(
  client: PoolClient,
  input: {
    conversationId: string;
    senderUserId: string;
    content: string;
  },
): Promise<MessageRecord> {
  const result = await client.query<MessageRecord>(
    `INSERT INTO messages (conversation_id, sender_user_id, content)
     VALUES ($1, $2, $3)
     RETURNING id,
               conversation_id AS "conversationId",
               sender_user_id AS "senderUserId",
               content,
               created_at AS "createdAt"`,
    [input.conversationId, input.senderUserId, input.content],
  );

  return result.rows[0];
}

export async function touchConversation(
  client: PoolClient,
  conversationId: string,
  providerResponded: boolean,
): Promise<void> {
  await client.query(
    `UPDATE conversations
        SET last_message_at = now(),
            provider_first_response_at = CASE
              WHEN $2::boolean AND provider_first_response_at IS NULL THEN now()
              ELSE provider_first_response_at
            END,
            updated_at = now()
      WHERE id = $1`,
    [conversationId, providerResponded],
  );
}

export async function listMessages(
  conversationId: string,
  limit: number,
  offset: number,
): Promise<{ items: MessageRecord[]; total: number }> {
  const result = await getDbPool().query<MessageRecord & { total: string }>(
    `SELECT id,
            conversation_id AS "conversationId",
            sender_user_id AS "senderUserId",
            content,
            created_at AS "createdAt",
            COUNT(*) OVER() AS total
       FROM messages
      WHERE conversation_id = $1
      ORDER BY created_at, id
      LIMIT $2 OFFSET $3`,
    [conversationId, limit, offset],
  );

  return {
    total: result.rows[0] ? Number(result.rows[0].total) : 0,
    items: result.rows.map((row) => ({
      id: row.id,
      conversationId: row.conversationId,
      senderUserId: row.senderUserId,
      content: row.content,
      createdAt: row.createdAt,
    })),
  };
}
