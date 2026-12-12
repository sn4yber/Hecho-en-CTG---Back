import { jsonError } from "@/server/http/errors";
import { parseQuery } from "@/server/http/parseQuery";
import { requireRoles } from "@/server/http/roleAuth";
import { getAdminRiskFlags } from "@/server/services/complaintService";
import { riskFlagsQuerySchema } from "@/shared/schemas/complaints";

export async function GET(request: Request) {
  try {
    await requireRoles(request, ["ADMIN", "AUDITOR"]);
    const query = parseQuery(request, riskFlagsQuerySchema);

    return Response.json(await getAdminRiskFlags(query));
  } catch (error) {
    return jsonError(error);
  }
}
