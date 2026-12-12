import { jsonError } from "@/server/http/errors";
import { parseQuery } from "@/server/http/parseQuery";
import { requireRoles } from "@/server/http/roleAuth";
import { getAdminTourists } from "@/server/services/touristService";
import { touristAdminQuerySchema } from "@/shared/schemas/tourists";

export async function GET(request: Request) {
  try {
    await requireRoles(request, ["ADMIN", "AUDITOR"]);
    const query = parseQuery(request, touristAdminQuerySchema);

    return Response.json(await getAdminTourists(query));
  } catch (error) {
    return jsonError(error);
  }
}
