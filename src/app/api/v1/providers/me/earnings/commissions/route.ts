import { jsonError } from "@/server/http/errors";
import { parseQuery } from "@/server/http/parseQuery";
import { requireRoles } from "@/server/http/roleAuth";
import { getMyCommissionEvents } from "@/server/services/commissionService";
import { commissionEventsQuerySchema } from "@/shared/schemas/commissions";

export async function GET(request: Request) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    const query = parseQuery(request, commissionEventsQuerySchema);

    return Response.json(await getMyCommissionEvents(user.id, query));
  } catch (error) {
    return jsonError(error);
  }
}
