import { jsonError } from "@/server/http/errors";
import { parseQuery } from "@/server/http/parseQuery";
import { requireRoles } from "@/server/http/roleAuth";
import { getAdminSuccessCases } from "@/server/services/successCaseService";
import { successCaseQuerySchema } from "@/shared/schemas/successCases";

export async function GET(request: Request) {
  try {
    await requireRoles(request, ["ADMIN", "AUDITOR"]);
    const query = parseQuery(request, successCaseQuerySchema);

    return Response.json(await getAdminSuccessCases(query));
  } catch (error) {
    return jsonError(error);
  }
}
