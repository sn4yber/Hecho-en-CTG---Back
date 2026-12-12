import { jsonError } from "@/server/http/errors";
import { requireRoles } from "@/server/http/roleAuth";
import { getMyEarnings } from "@/server/services/commissionService";

export async function GET(request: Request) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    return Response.json(await getMyEarnings(user.id));
  } catch (error) {
    return jsonError(error);
  }
}
