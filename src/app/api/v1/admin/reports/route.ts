import { jsonError } from "@/server/http/errors";
import { requireRoles } from "@/server/http/roleAuth";
import { getAdminReportsSummary } from "@/server/services/adminService";

export async function GET(request: Request) {
  try {
    await requireRoles(request, ["ADMIN", "AUDITOR"]);
    return Response.json(await getAdminReportsSummary());
  } catch (error) {
    return jsonError(error);
  }
}
