import "server-only";

import type { PoolClient } from "pg";

import { getDbPool } from "@/server/db";
import type { SealStatus } from "@/server/repositories/sealRepository";
import type {
  ComplaintCategory,
  ComplaintSeverity,
} from "@/shared/schemas/complaints";

export type ComplaintStatus = "OPEN" | "UPHELD" | "DISMISSED";
export type RiskLevel = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface ComplaintSeal {
  id: string;
  providerId: string;
  hostId: string;
  status: SealStatus;
  businessName: string;
}

export interface ComplaintRecord {
  id: string;
  sealId: string;
  description: string;
  category: ComplaintCategory;
  severity: ComplaintSeverity;
  oneTimeCodeId: string | null;
  verifiedPurchase: boolean;
  weight: "LOW" | "HIGH";
  providerReply: string | null;
  providerRepliedAt: Date | null;
  status: ComplaintStatus;
  openedAt: Date;
  resolvedAt: Date | null;
  resolutionNote: string | null;
}

export interface ComplaintAccess {
  complaintId: string;
  sealId: string;
  providerId: string;
  providerUserId: string;
  hostUserId: string;
  touristUserId: string | null;
}

export interface ComplaintEvidence {
  id: string;
  url: string;
  mimeType: string;
  originalName: string | null;
  sizeBytes: number;
  createdAt: Date;
}

export interface ComplaintListItem extends ComplaintRecord {
  providerId: string;
  businessName: string;
  hostId: string;
  evidenceCount: number;
}

export interface ComplaintDetail extends ComplaintListItem {
  evidence: ComplaintEvidence[];
}

export interface LockedComplaint {
  id: string;
  sealId: string;
  providerId: string;
  providerHostId: string;
  status: ComplaintStatus;
}

export interface ProviderRiskFlags {
  providerId: string;
  businessName: string;
  hostId: string;
  openComplaints: number;
  upheldComplaints: number;
  dismissedComplaints: number;
  criticalOpen: number;
  highOpen: number;
  priceAbuseOpen: number;
  harassmentOpen: number;
  misleadingOpen: number;
  safetyOpen: number;
  freeSampleOpen: number;
  paymentDeviceOpen: number;
  documentRetentionOpen: number;
  noVisiblePriceOpen: number;
  recentUpheld180d: number;
  lastComplaintAt: Date | null;
  riskLevel: RiskLevel;
}

const complaintColumns = `
  c.id,
  c.seal_id AS "sealId",
  c.description,
  c.category,
  c.severity,
  c.one_time_code_id AS "oneTimeCodeId",
  c.verified_purchase AS "verifiedPurchase",
  c.weight,
  c.provider_reply AS "providerReply",
  c.provider_replied_at AS "providerRepliedAt",
  c.status,
  c.opened_at AS "openedAt",
  c.resolved_at AS "resolvedAt",
  c.resolution_note AS "resolutionNote"
`;

const riskColumns = `
  provider_id AS "providerId",
  business_name AS "businessName",
  host_id AS "hostId",
  open_complaints AS "openComplaints",
  upheld_complaints AS "upheldComplaints",
  dismissed_complaints AS "dismissedComplaints",
  critical_open AS "criticalOpen",
  high_open AS "highOpen",
  price_abuse_open AS "priceAbuseOpen",
  harassment_open AS "harassmentOpen",
  misleading_open AS "misleadingOpen",
  safety_open AS "safetyOpen",
  free_sample_open AS "freeSampleOpen",
  payment_device_open AS "paymentDeviceOpen",
  document_retention_open AS "documentRetentionOpen",
  no_visible_price_open AS "noVisiblePriceOpen",
  recent_upheld_180d AS "recentUpheld180d",
  last_complaint_at AS "lastComplaintAt",
  risk_level AS "riskLevel"
`;

export async function findSealForComplaint(input: {
  sealId?: string;
  shortCode?: string;
}): Promise<ComplaintSeal | null> {
  const result = await getDbPool().query<ComplaintSeal>(
    `SELECT s.id,
            s.provider_id AS "providerId",
            p.host_id AS "hostId",
            s.status,
            p.business_name AS "businessName"
       FROM seals s
       JOIN providers p ON p.id = s.provider_id
      WHERE ($1::uuid IS NOT NULL AND s.id = $1)
         OR ($1::uuid IS NULL AND $2::text IS NOT NULL AND s.short_code = $2)
      LIMIT 1`,
    [input.sealId ?? null, input.shortCode ?? null],
  );

  return result.rows[0] ?? null;
}

export async function insertComplaint(
  client: PoolClient,
  input: {
    sealId: string;
    touristId: string | null;
    description: string;
    category: ComplaintCategory;
    severity: ComplaintSeverity;
    oneTimeCodeId: string | null;
    verifiedPurchase: boolean;
    weight: "LOW" | "HIGH";
  },
): Promise<ComplaintRecord> {
  const result = await client.query<ComplaintRecord>(
    `INSERT INTO complaints (
       seal_id, tourist_id, description, category, severity,
       one_time_code_id, verified_purchase, weight
     )
     VALUES (
       $1, $2, $3, $4::complaint_category, $5::complaint_severity,
       $6, $7, $8
     )
     RETURNING id,
               seal_id AS "sealId",
               description,
               category,
               severity,
               one_time_code_id AS "oneTimeCodeId",
               verified_purchase AS "verifiedPurchase",
               weight,
               provider_reply AS "providerReply",
               provider_replied_at AS "providerRepliedAt",
               status,
               opened_at AS "openedAt",
               resolved_at AS "resolvedAt",
               resolution_note AS "resolutionNote"`,
    [
      input.sealId,
      input.touristId,
      input.description,
      input.category,
      input.severity,
      input.oneTimeCodeId,
      input.verifiedPurchase,
      input.weight,
    ],
  );

  return result.rows[0];
}

export async function getComplaintAccess(
  complaintId: string,
): Promise<ComplaintAccess | null> {
  const result = await getDbPool().query<ComplaintAccess>(
    `SELECT c.id AS "complaintId",
            c.seal_id AS "sealId",
            p.id AS "providerId",
            p.user_id AS "providerUserId",
            h.user_id AS "hostUserId",
            t.user_id AS "touristUserId"
       FROM complaints c
       JOIN seals s ON s.id = c.seal_id
       JOIN providers p ON p.id = s.provider_id
       JOIN hosts h ON h.id = p.host_id
       LEFT JOIN tourists t ON t.id = c.tourist_id
      WHERE c.id = $1`,
    [complaintId],
  );

  return result.rows[0] ?? null;
}

export async function lockComplaintForHost(
  client: PoolClient,
  complaintId: string,
): Promise<LockedComplaint | null> {
  const result = await client.query<LockedComplaint>(
    `SELECT c.id,
            c.seal_id AS "sealId",
            s.provider_id AS "providerId",
            p.host_id AS "providerHostId",
            c.status
       FROM complaints c
       JOIN seals s ON s.id = c.seal_id
       JOIN providers p ON p.id = s.provider_id
      WHERE c.id = $1
      FOR UPDATE OF c`,
    [complaintId],
  );

  return result.rows[0] ?? null;
}

export async function addHostContext(
  client: PoolClient,
  input: {
    complaintId: string;
    hostId: string;
    context: string;
  },
): Promise<void> {
  await client.query(
    `UPDATE complaints c
        SET host_context = $3,
            host_context_at = now()
       FROM seals s
       JOIN providers p ON p.id = s.provider_id
      WHERE c.id = $1
        AND c.seal_id = s.id
        AND p.host_id = $2`,
    [input.complaintId, input.hostId, input.context],
  );
}

export async function replyToComplaint(  client: PoolClient,
  input: {
    complaintId: string;
    providerId: string;
    reply: string;
  },
): Promise<ComplaintRecord> {
  const result = await client.query<ComplaintRecord>(
    `UPDATE complaints c
        SET provider_reply = $3,
            provider_replied_at = now()
       FROM seals s
      WHERE c.id = $1
        AND c.seal_id = s.id
        AND s.provider_id = $2
      RETURNING c.id,
                c.seal_id AS "sealId",
                c.description,
                c.category,
                c.severity,
                c.one_time_code_id AS "oneTimeCodeId",
                c.verified_purchase AS "verifiedPurchase",
                c.weight,
                c.provider_reply AS "providerReply",
                c.provider_replied_at AS "providerRepliedAt",
                c.status,
                c.opened_at AS "openedAt",
                c.resolved_at AS "resolvedAt",
                c.resolution_note AS "resolutionNote"`,
    [input.complaintId, input.providerId, input.reply],
  );

  return result.rows[0];
}

export async function resolveComplaint(  client: PoolClient,
  input: {
    complaintId: string;
    hostId: string;
    status: "UPHELD" | "DISMISSED";
    resolutionNote: string | null;
  },
): Promise<ComplaintRecord> {
  const result = await client.query<ComplaintRecord>(
    `UPDATE complaints
        SET status = $2::complaint_status,
            resolved_by_host_id = $3,
            resolved_at = now(),
            resolution_note = $4
      WHERE id = $1
      RETURNING id,
                seal_id AS "sealId",
                description,
                category,
                severity,
                one_time_code_id AS "oneTimeCodeId",
                verified_purchase AS "verifiedPurchase",
                weight,
                provider_reply AS "providerReply",
                provider_replied_at AS "providerRepliedAt",
                status,
                opened_at AS "openedAt",
                resolved_at AS "resolvedAt",
                resolution_note AS "resolutionNote"`,
    [input.complaintId, input.status, input.hostId, input.resolutionNote],
  );

  return result.rows[0];
}

export async function countVerifiedUpheldComplaints(
  client: PoolClient,
  sealId: string,
): Promise<number> {
  const result = await client.query<{ count: string }>(
    `SELECT count(DISTINCT one_time_code_id)::text AS count
       FROM complaints
      WHERE seal_id = $1
        AND status = 'UPHELD'
        AND verified_purchase = true
        AND weight = 'HIGH'
        AND one_time_code_id IS NOT NULL`,
    [sealId],
  );

  return Number(result.rows[0]?.count ?? 0);
}

export async function findOpenComplaintForSeal(  client: PoolClient,
  complaintId: string,
  sealId: string,
): Promise<boolean> {
  const result = await client.query(
    `SELECT 1
       FROM complaints
      WHERE id = $1
        AND seal_id = $2
        AND status = 'OPEN'
      FOR UPDATE`,
    [complaintId, sealId],
  );

  return (result.rowCount ?? 0) > 0;
}

export async function listHostComplaints(
  hostId: string,
  input: {
    status?: ComplaintStatus;
    category?: ComplaintCategory;
    severity?: ComplaintSeverity;
    providerId?: string;
    limit: number;
    offset: number;
  },
): Promise<{ items: ComplaintListItem[]; total: number }> {
  const result = await getDbPool().query<
    ComplaintListItem & { total: string }
  >(
    `SELECT ${complaintColumns},
            p.id AS "providerId",
            p.business_name AS "businessName",
            p.host_id AS "hostId",
            (SELECT count(*)::int
               FROM media m
              WHERE m.entity_type = 'COMPLAINT_EVIDENCE'
                AND m.entity_id = c.id) AS "evidenceCount",
            COUNT(*) OVER() AS total
       FROM complaints c
       JOIN seals s ON s.id = c.seal_id
       JOIN providers p ON p.id = s.provider_id
      WHERE p.host_id = $1
        AND ($2::complaint_status IS NULL OR c.status = $2::complaint_status)
        AND ($3::complaint_category IS NULL OR c.category = $3::complaint_category)
        AND ($4::complaint_severity IS NULL OR c.severity = $4::complaint_severity)
        AND ($5::uuid IS NULL OR p.id = $5::uuid)
      ORDER BY
        CASE c.severity
          WHEN 'CRITICAL' THEN 0
          WHEN 'HIGH' THEN 1
          WHEN 'MEDIUM' THEN 2
          ELSE 3
        END,
        c.opened_at DESC,
        c.id
      LIMIT $6 OFFSET $7`,
    [
      hostId,
      input.status ?? null,
      input.category ?? null,
      input.severity ?? null,
      input.providerId ?? null,
      input.limit,
      input.offset,
    ],
  );

  return {
    total: result.rows[0] ? Number(result.rows[0].total) : 0,
    items: result.rows.map(mapComplaintListItem),
  };
}

export async function listAdminComplaints(input: {
  status?: ComplaintStatus;
  category?: ComplaintCategory;
  severity?: ComplaintSeverity;
  providerId?: string;
  limit: number;
  offset: number;
}): Promise<{ items: ComplaintListItem[]; total: number }> {
  const result = await getDbPool().query<
    ComplaintListItem & { total: string }
  >(
    `SELECT ${complaintColumns},
            p.id AS "providerId",
            p.business_name AS "businessName",
            p.host_id AS "hostId",
            (SELECT count(*)::int
               FROM media m
              WHERE m.entity_type = 'COMPLAINT_EVIDENCE'
                AND m.entity_id = c.id) AS "evidenceCount",
            COUNT(*) OVER() AS total
       FROM complaints c
       JOIN seals s ON s.id = c.seal_id
       JOIN providers p ON p.id = s.provider_id
      WHERE ($1::complaint_status IS NULL OR c.status = $1::complaint_status)
        AND ($2::complaint_category IS NULL OR c.category = $2::complaint_category)
        AND ($3::complaint_severity IS NULL OR c.severity = $3::complaint_severity)
        AND ($4::uuid IS NULL OR p.id = $4::uuid)
      ORDER BY
        CASE c.severity
          WHEN 'CRITICAL' THEN 0
          WHEN 'HIGH' THEN 1
          WHEN 'MEDIUM' THEN 2
          ELSE 3
        END,
        c.opened_at DESC,
        c.id
      LIMIT $5 OFFSET $6`,
    [
      input.status ?? null,
      input.category ?? null,
      input.severity ?? null,
      input.providerId ?? null,
      input.limit,
      input.offset,
    ],
  );

  return {
    total: result.rows[0] ? Number(result.rows[0].total) : 0,
    items: result.rows.map(mapComplaintListItem),
  };
}

function mapComplaintListItem(
  row: ComplaintListItem & { total?: string },
): ComplaintListItem {
  return {
    id: row.id,
    sealId: row.sealId,
    description: row.description,
    category: row.category,
    severity: row.severity,
    oneTimeCodeId: row.oneTimeCodeId,
    verifiedPurchase: row.verifiedPurchase,
    weight: row.weight,
    providerReply: row.providerReply,
    providerRepliedAt: row.providerRepliedAt,
    status: row.status,
    openedAt: row.openedAt,
    resolvedAt: row.resolvedAt,
    resolutionNote: row.resolutionNote,
    providerId: row.providerId,
    businessName: row.businessName,
    hostId: row.hostId,
    evidenceCount: Number(row.evidenceCount),
  };
}

export async function getComplaintDetail(
  complaintId: string,
  hostId?: string,
): Promise<ComplaintDetail | null> {
  const result = await getDbPool().query<ComplaintListItem>(
    `SELECT ${complaintColumns},
            p.id AS "providerId",
            p.business_name AS "businessName",
            p.host_id AS "hostId",
            (SELECT count(*)::int
               FROM media m
              WHERE m.entity_type = 'COMPLAINT_EVIDENCE'
                AND m.entity_id = c.id) AS "evidenceCount"
       FROM complaints c
       JOIN seals s ON s.id = c.seal_id
       JOIN providers p ON p.id = s.provider_id
      WHERE c.id = $1
        AND ($2::uuid IS NULL OR p.host_id = $2::uuid)`,
    [complaintId, hostId ?? null],
  );

  const row = result.rows[0];
  if (!row) return null;

  const evidence = await getComplaintEvidence(complaintId);
  return { ...mapComplaintListItem(row), evidence };
}

export async function getComplaintEvidence(
  complaintId: string,
): Promise<ComplaintEvidence[]> {
  const result = await getDbPool().query<{
    id: string;
    mimeType: string;
    originalName: string | null;
    sizeBytes: number;
    createdAt: Date;
  }>(
    `SELECT id,
            mime_type AS "mimeType",
            original_name AS "originalName",
            size_bytes::float8 AS "sizeBytes",
            created_at AS "createdAt"
       FROM media
      WHERE entity_type = 'COMPLAINT_EVIDENCE'
        AND entity_id = $1
      ORDER BY created_at, id`,
    [complaintId],
  );

  return result.rows.map((row) => ({
    id: row.id,
    url: `/api/v1/media/${row.id}`,
    mimeType: row.mimeType,
    originalName: row.originalName,
    sizeBytes: row.sizeBytes,
    createdAt: row.createdAt,
  }));
}

export async function getProviderRiskFlags(
  providerId: string,
): Promise<ProviderRiskFlags | null> {
  const result = await getDbPool().query<ProviderRiskFlags>(
    `SELECT ${riskColumns}
       FROM v_provider_risk_flags
      WHERE provider_id = $1`,
    [providerId],
  );

  return result.rows[0] ?? null;
}

export async function getHostProviderRiskFlags(
  hostId: string,
  providerId: string,
): Promise<ProviderRiskFlags | null> {
  const result = await getDbPool().query<ProviderRiskFlags>(
    `SELECT ${riskColumns}
       FROM v_provider_risk_flags
      WHERE host_id = $1 AND provider_id = $2`,
    [hostId, providerId],
  );

  return result.rows[0] ?? null;
}

export async function listRiskFlags(input: {
  riskLevel?: RiskLevel;
  limit: number;
  offset: number;
}): Promise<{ items: ProviderRiskFlags[]; total: number }> {
  const result = await getDbPool().query<
    ProviderRiskFlags & { total: string }
  >(
    `SELECT ${riskColumns},
            COUNT(*) OVER() AS total
       FROM v_provider_risk_flags
      WHERE ($1::text IS NULL OR risk_level = $1)
      ORDER BY
        CASE risk_level
          WHEN 'CRITICAL' THEN 0
          WHEN 'HIGH' THEN 1
          WHEN 'MEDIUM' THEN 2
          ELSE 3
        END,
        open_complaints DESC,
        last_complaint_at DESC NULLS LAST
      LIMIT $2 OFFSET $3`,
    [input.riskLevel ?? null, input.limit, input.offset],
  );

  return {
    total: result.rows[0] ? Number(result.rows[0].total) : 0,
    items: result.rows.map((row) => ({
      providerId: row.providerId,
      businessName: row.businessName,
      hostId: row.hostId,
      openComplaints: row.openComplaints,
      upheldComplaints: row.upheldComplaints,
      dismissedComplaints: row.dismissedComplaints,
      criticalOpen: row.criticalOpen,
      highOpen: row.highOpen,
      priceAbuseOpen: row.priceAbuseOpen,
      harassmentOpen: row.harassmentOpen,
      misleadingOpen: row.misleadingOpen,
      safetyOpen: row.safetyOpen,
      freeSampleOpen: row.freeSampleOpen,
      paymentDeviceOpen: row.paymentDeviceOpen,
      documentRetentionOpen: row.documentRetentionOpen,
      noVisiblePriceOpen: row.noVisiblePriceOpen,
      recentUpheld180d: row.recentUpheld180d,
      lastComplaintAt: row.lastComplaintAt,
      riskLevel: row.riskLevel,
    })),
  };
}
