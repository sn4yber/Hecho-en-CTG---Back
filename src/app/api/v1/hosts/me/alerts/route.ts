import { jsonError } from "@/server/http/errors";
import { parseQuery } from "@/server/http/parseQuery";
import { requireRoles } from "@/server/http/roleAuth";
import { getHostAlerts } from "@/server/services/hostService";
import { hostAlertQuerySchema } from "@/shared/schemas/hosts";

export async function GET(request: Request) {
  try {
    const user = await requireRoles(request, ["HOST"]);
    const query = parseQuery(request, hostAlertQuerySchema);

    return Response.json(await getHostAlerts(user.id, query));
  } catch (error) {
    return jsonError(error);
  }
}
