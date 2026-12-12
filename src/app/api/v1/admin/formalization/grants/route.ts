import { jsonError } from "@/server/http/errors";
import { parseQuery } from "@/server/http/parseQuery";
import { requireRoles } from "@/server/http/roleAuth";
import { getAdminGrants } from "@/server/services/grantService";
import { grantQuerySchema } from "@/shared/schemas/grants";

export async function GET(request: Request) {
  try {
    await requireRoles(request, ["ADMIN", "AUDITOR"]);
    const query = parseQuery(request, grantQuerySchema);

    return Response.json(await getAdminGrants(query));
  } catch (error) {
    return jsonError(error);
  }
}
