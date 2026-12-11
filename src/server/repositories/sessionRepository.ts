import "server-only";

import { createHash, randomBytes } from "node:crypto";

import type { QueryResult, QueryResultRow } from "pg";

import { getDbPool } from "@/server/db";
import type { ClientInfo } from "@/server/http/clientInfo";

export const REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;

/** Ventana para tolerar refresh concurrentes antes de tratarlos como reuso. */
const REUSE_GRACE_MS = 10_000;

interface Queryable {
  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[],
  ): Promise<QueryResult<T>>;
}

export interface CreatedSession {
  id: string;
  refreshToken: string;
  expiresAt: Date;
}

export type RotationResult =
  | { status: "ok"; userId: string; session: CreatedSession }
  | { status: "invalid" }
  | { status: "expired"; userId: string }
  | { status: "reuse"; userId: string };

export interface SessionListItem {
  id: string;
  createdAt: Date;
  lastUsedAt: Date | null;
  expiresAt: Date;
  userAgent: string | null;
  ipAddress: string | null;
  current: boolean;
}

export interface SecurityEventInput {
  userId?: string | null;
  email?: string | null;
  eventType: string;
  clientInfo: ClientInfo;
  metadata?: Record<string, unknown> | null;
}

function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(
  db: Queryable,
  userId: string,
  clientInfo: ClientInfo,
): Promise<CreatedSession> {
  const refreshToken = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000);

  const result = await db.query<{ id: string }>(
    `INSERT INTO auth_sessions (user_id, refresh_token_hash, user_agent, ip_address, expires_at)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [userId, hashRefreshToken(refreshToken), clientInfo.userAgent, clientInfo.ipAddress, expiresAt],
  );

  return { id: result.rows[0].id, refreshToken, expiresAt };
}

export async function rotateSession(
  client: Queryable,
  input: { refreshToken: string; clientInfo: ClientInfo },
): Promise<RotationResult> {
  const result = await client.query<{
    id: string;
    user_id: string;
    is_expired: boolean;
    revoked_at: Date | null;
    revoked_ago_ms: string | null;
    replaced_by_session_id: string | null;
  }>(
    `SELECT id,
            user_id,
            expires_at <= now() AS is_expired,
            revoked_at,
            CASE WHEN revoked_at IS NULL THEN NULL
                 ELSE EXTRACT(EPOCH FROM (now() - revoked_at)) * 1000
            END AS revoked_ago_ms,
            replaced_by_session_id
     FROM auth_sessions
     WHERE refresh_token_hash = $1
     FOR UPDATE`,
    [hashRefreshToken(input.refreshToken)],
  );

  const session = result.rows[0];
  if (!session) return { status: "invalid" };

  if (session.revoked_at) {
    const revokedAgoMs = session.revoked_ago_ms === null ? 0 : Number(session.revoked_ago_ms);
    if (session.replaced_by_session_id && revokedAgoMs > REUSE_GRACE_MS) {
      return { status: "reuse", userId: session.user_id };
    }
    return { status: "invalid" };
  }

  if (session.is_expired) {
    return { status: "expired", userId: session.user_id };
  }

  const created = await createSession(client, session.user_id, input.clientInfo);

  await client.query(
    `UPDATE auth_sessions
        SET revoked_at = now(),
            last_used_at = now(),
            replaced_by_session_id = $2
      WHERE id = $1`,
    [session.id, created.id],
  );

  return { status: "ok", userId: session.user_id, session: created };
}

export async function revokeSessionByRefreshToken(
  db: Queryable,
  refreshToken: string,
): Promise<{ userId: string } | null> {
  const result = await db.query<{ user_id: string }>(
    `UPDATE auth_sessions
        SET revoked_at = now()
      WHERE refresh_token_hash = $1
        AND revoked_at IS NULL
      RETURNING user_id`,
    [hashRefreshToken(refreshToken)],
  );

  const row = result.rows[0];
  return row ? { userId: row.user_id } : null;
}

export async function revokeSessionById(
  db: Queryable,
  userId: string,
  sessionId: string,
): Promise<boolean> {
  const result = await db.query(
    `UPDATE auth_sessions
        SET revoked_at = now()
      WHERE id = $1
        AND user_id = $2
        AND revoked_at IS NULL
      RETURNING id`,
    [sessionId, userId],
  );

  return (result.rowCount ?? 0) > 0;
}

export async function revokeAllUserSessions(
  db: Queryable,
  userId: string,
  exceptSessionId: string | null = null,
): Promise<number> {
  const result = await db.query(
    `UPDATE auth_sessions
        SET revoked_at = now()
      WHERE user_id = $1
        AND revoked_at IS NULL
        AND ($2::uuid IS NULL OR id <> $2)`,
    [userId, exceptSessionId],
  );

  return result.rowCount ?? 0;
}

export async function listUserSessions(
  userId: string,
  currentSessionId: string,
): Promise<SessionListItem[]> {
  const result = await getDbPool().query<{
    id: string;
    createdAt: Date;
    lastUsedAt: Date | null;
    expiresAt: Date;
    userAgent: string | null;
    ipAddress: string | null;
  }>(
    `SELECT id,
            created_at AS "createdAt",
            last_used_at AS "lastUsedAt",
            expires_at AS "expiresAt",
            user_agent AS "userAgent",
            ip_address AS "ipAddress"
       FROM auth_sessions
      WHERE user_id = $1
        AND revoked_at IS NULL
        AND expires_at > now()
      ORDER BY created_at DESC`,
    [userId],
  );

  return result.rows.map((row) => ({
    ...row,
    current: row.id === currentSessionId,
  }));
}

export async function recordSecurityEvent(
  db: Queryable,
  event: SecurityEventInput,
): Promise<void> {
  await db.query(
    `INSERT INTO security_events (user_id, email, event_type, ip_address, user_agent, metadata)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      event.userId ?? null,
      event.email ?? null,
      event.eventType,
      event.clientInfo.ipAddress,
      event.clientInfo.userAgent,
      event.metadata ? JSON.stringify(event.metadata) : null,
    ],
  );
}
