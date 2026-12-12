import { jsonError } from "@/server/http/errors";
import { requireRoles } from "@/server/http/roleAuth";
import { getMyPoints } from "@/server/services/pointService";

export async function GET(request: Request) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    return Response.json(await getMyPoints(user.id));
  } catch (error) {
    return jsonError(error);
  }
}
