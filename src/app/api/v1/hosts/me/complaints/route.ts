import { jsonError } from "@/server/http/errors";
import { parseQuery } from "@/server/http/parseQuery";
import { requireRoles } from "@/server/http/roleAuth";
import { getHostComplaints } from "@/server/services/hostService";
import { hostComplaintQuerySchema } from "@/shared/schemas/hosts";

export async function GET(request: Request) {
  try {
    const user = await requireRoles(request, ["HOST"]);
    const query = parseQuery(request, hostComplaintQuerySchema);

    return Response.json(await getHostComplaints(user.id, query));
  } catch (error) {
    return jsonError(error);
  }
}
