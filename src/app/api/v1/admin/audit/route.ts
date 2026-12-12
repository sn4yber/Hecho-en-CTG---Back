import { jsonError } from "@/server/http/errors";
import { parseQuery } from "@/server/http/parseQuery";
import { requireRoles } from "@/server/http/roleAuth";
import { getAdminAuditLog } from "@/server/services/adminService";
import { adminAuditQuerySchema } from "@/shared/schemas/admin";

export async function GET(request: Request) {
  try {
    await requireRoles(request, ["ADMIN", "AUDITOR"]);
    const query = parseQuery(request, adminAuditQuerySchema);

    return Response.json(await getAdminAuditLog(query));
  } catch (error) {
    return jsonError(error);
  }
}
