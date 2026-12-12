import "server-only";

import {
  getAdminReports,
  listAuditLog,
} from "@/server/repositories/adminRepository";
import type { AdminAuditQueryInput } from "@/shared/schemas/admin";

export async function getAdminReportsSummary() {
  return getAdminReports();
}

export async function getAdminAuditLog(query: AdminAuditQueryInput) {
  return listAuditLog(query);
}
