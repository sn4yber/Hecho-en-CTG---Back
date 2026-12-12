import { jsonError } from "@/server/http/errors";
import { requireRoles } from "@/server/http/roleAuth";
import { getMyPositioning } from "@/server/services/positioningService";

export async function GET(request: Request) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    return Response.json(await getMyPositioning(user.id));
  } catch (error) {
    return jsonError(error);
  }
}
