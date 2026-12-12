import "server-only";

import { getDbPool } from "@/server/db";
import type { AdminAuditQueryInput } from "@/shared/schemas/admin";

export interface AdminReports {
  providers: {
    total: number;
    pending: number;
    sealed: number;
    paused: number;
    revoked: number;
    formalized: number;
    byStatus: Record<string, number>;
    byNeighborhood: Array<{ neighborhood: string; total: number }>;
  };
  seals: {
    active: number;
    paused: number;
    revoked: number;
    last30Days: number;
  };
  reviews: {
    total: number;
    avgRating: number;
    last30Days: number;
  };
  complaints: {
    open: number;
    upheld: number;
    dismissed: number;
  };
  alerts: { open: number };
  bookings: {
    total: number;
    requested: number;
    confirmed: number;
    rejected: number;
    cancelled: number;
    completed: number;
  };
  users: {
    total: number;
    active: number;
    byRole: Record<string, number>;
  };
  formalization: {
    stepsDone: number;
    providersFormalized: number;
  };
}

export interface AuditLogItem {
  id: string;
  occurredAt: Date;
  actorUserId: string | null;
  actorRole: string | null;
  action: string;
  tableName: string;
  recordId: string | null;
  oldData: unknown;
  newData: unknown;
}

interface AdminReportsRow {
  providersTotal: number;
  providersPending: number;
  providersSealed: number;
  providersPaused: number;
  providersRevoked: number;
  providersFormalized: number;
  providersByStatus: Record<string, number>;
  providersByNeighborhood: Array<{ neighborhood: string; total: number }>;
  sealsActive: number;
  sealsPaused: number;
  sealsRevoked: number;
  sealsLast30Days: number;
  reviewsTotal: number;
  reviewsAvg: string;
  reviewsLast30Days: number;
  complaintsOpen: number;
  complaintsUpheld: number;
  complaintsDismissed: number;
  alertsOpen: number;
  bookingsTotal: number;
  bookingsRequested: number;
  bookingsConfirmed: number;
  bookingsRejected: number;
  bookingsCancelled: number;
  bookingsCompleted: number;
  usersTotal: number;
  usersActive: number;
  usersByRole: Record<string, number>;
  formalizationStepsDone: number;
}

export async function getAdminReports(): Promise<AdminReports> {
  const result = await getDbPool().query<AdminReportsRow>(
    `SELECT
       (SELECT count(*)::int FROM providers) AS "providersTotal",
       (SELECT count(*)::int FROM providers WHERE status = 'PENDING_ENDORSEMENT') AS "providersPending",
       (SELECT count(*)::int FROM providers WHERE status = 'SEALED') AS "providersSealed",
       (SELECT count(*)::int FROM providers WHERE status = 'PAUSED') AS "providersPaused",
       (SELECT count(*)::int FROM providers WHERE status = 'REVOKED') AS "providersRevoked",
       (SELECT count(*)::int
          FROM providers p
         WHERE (SELECT count(*) FROM formalization_steps) > 0
           AND (SELECT count(*) FROM provider_formalization_progress f
                 WHERE f.provider_id = p.id AND f.status = 'DONE')
               = (SELECT count(*) FROM formalization_steps)
       ) AS "providersFormalized",
       (SELECT COALESCE(jsonb_object_agg(status, total), '{}'::jsonb)
          FROM (SELECT status::text AS status, count(*)::int AS total
                  FROM providers GROUP BY status) x
       ) AS "providersByStatus",
       (SELECT COALESCE(jsonb_agg(jsonb_build_object('neighborhood', name, 'total', total) ORDER BY name), '[]'::jsonb)
          FROM (SELECT n.name, count(*)::int AS total
                  FROM providers p
                  JOIN neighborhoods n ON n.id = p.neighborhood_id
                 GROUP BY n.name) x
       ) AS "providersByNeighborhood",
       (SELECT count(*)::int FROM seals WHERE status = 'ACTIVE') AS "sealsActive",
       (SELECT count(*)::int FROM seals WHERE status = 'PAUSED') AS "sealsPaused",
       (SELECT count(*)::int FROM seals WHERE status = 'REVOKED') AS "sealsRevoked",
       (SELECT count(*)::int FROM seals WHERE granted_at >= now() - interval '30 days') AS "sealsLast30Days",
       (SELECT count(*)::int FROM reviews) AS "reviewsTotal",
       (SELECT COALESCE(round(avg(rating), 2), 0) FROM reviews) AS "reviewsAvg",
       (SELECT count(*)::int FROM reviews WHERE created_at >= now() - interval '30 days') AS "reviewsLast30Days",
       (SELECT count(*)::int FROM complaints WHERE status = 'OPEN') AS "complaintsOpen",
       (SELECT count(*)::int FROM complaints WHERE status = 'UPHELD') AS "complaintsUpheld",
       (SELECT count(*)::int FROM complaints WHERE status = 'DISMISSED') AS "complaintsDismissed",
       (SELECT count(*)::int FROM rating_alerts WHERE status = 'OPEN') AS "alertsOpen",
       (SELECT count(*)::int FROM bookings) AS "bookingsTotal",
       (SELECT count(*)::int FROM bookings WHERE status = 'REQUESTED') AS "bookingsRequested",
       (SELECT count(*)::int FROM bookings WHERE status = 'CONFIRMED') AS "bookingsConfirmed",
       (SELECT count(*)::int FROM bookings WHERE status = 'REJECTED') AS "bookingsRejected",
       (SELECT count(*)::int FROM bookings WHERE status = 'CANCELLED') AS "bookingsCancelled",
       (SELECT count(*)::int FROM bookings WHERE status = 'COMPLETED') AS "bookingsCompleted",
       (SELECT count(*)::int FROM users) AS "usersTotal",
       (SELECT count(*)::int FROM users WHERE is_active) AS "usersActive",
       (SELECT COALESCE(jsonb_object_agg(role, total), '{}'::jsonb)
          FROM (SELECT role::text AS role, count(*)::int AS total
                  FROM user_roles GROUP BY role) x
       ) AS "usersByRole",
       (SELECT count(*)::int FROM provider_formalization_progress WHERE status = 'DONE') AS "formalizationStepsDone"`,
  );

  const row = result.rows[0];

  return {
    providers: {
      total: row.providersTotal,
      pending: row.providersPending,
      sealed: row.providersSealed,
      paused: row.providersPaused,
      revoked: row.providersRevoked,
      formalized: row.providersFormalized,
      byStatus: row.providersByStatus,
      byNeighborhood: row.providersByNeighborhood,
    },
    seals: {
      active: row.sealsActive,
      paused: row.sealsPaused,
      revoked: row.sealsRevoked,
      last30Days: row.sealsLast30Days,
    },
    reviews: {
      total: row.reviewsTotal,
      avgRating: Number(row.reviewsAvg),
      last30Days: row.reviewsLast30Days,
    },
    complaints: {
      open: row.complaintsOpen,
      upheld: row.complaintsUpheld,
      dismissed: row.complaintsDismissed,
    },
    alerts: { open: row.alertsOpen },
    bookings: {
      total: row.bookingsTotal,
      requested: row.bookingsRequested,
      confirmed: row.bookingsConfirmed,
      rejected: row.bookingsRejected,
      cancelled: row.bookingsCancelled,
      completed: row.bookingsCompleted,
    },
    users: {
      total: row.usersTotal,
      active: row.usersActive,
      byRole: row.usersByRole,
    },
    formalization: {
      stepsDone: row.formalizationStepsDone,
      providersFormalized: row.providersFormalized,
    },
  };
}

export async function listAuditLog(
  query: AdminAuditQueryInput,
): Promise<{ items: AuditLogItem[]; total: number }> {
  const conditions: string[] = [];
  const values: unknown[] = [];

  if (query.table) {
    values.push(query.table);
    conditions.push(`table_name = $${values.length}`);
  }
  if (query.recordId) {
    values.push(query.recordId);
    conditions.push(`record_id = $${values.length}`);
  }
  if (query.actorId) {
    values.push(query.actorId);
    conditions.push(`actor_user_id = $${values.length}`);
  }
  if (query.action) {
    values.push(query.action);
    conditions.push(`action = $${values.length}`);
  }
  if (query.from) {
    values.push(query.from);
    conditions.push(`occurred_at >= $${values.length}::timestamptz`);
  }
  if (query.to) {
    values.push(query.to);
    conditions.push(`occurred_at <= $${values.length}::timestamptz`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  values.push(query.limit);
  const limitIndex = values.length;
  values.push(query.offset);
  const offsetIndex = values.length;

  const result = await getDbPool().query<AuditLogItem & { total: string }>(
    `SELECT id::text,
            occurred_at AS "occurredAt",
            actor_user_id AS "actorUserId",
            actor_role AS "actorRole",
            action,
            table_name AS "tableName",
            record_id AS "recordId",
            old_data AS "oldData",
            new_data AS "newData",
            COUNT(*) OVER() AS total
       FROM audit_log
       ${where}
      ORDER BY occurred_at DESC, id DESC
      LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
    values,
  );

  return {
    total: result.rows[0] ? Number(result.rows[0].total) : 0,
    items: result.rows.map((row) => ({
      id: row.id,
      occurredAt: row.occurredAt,
      actorUserId: row.actorUserId,
      actorRole: row.actorRole,
      action: row.action,
      tableName: row.tableName,
      recordId: row.recordId,
      oldData: row.oldData,
      newData: row.newData,
    })),
  };
}
