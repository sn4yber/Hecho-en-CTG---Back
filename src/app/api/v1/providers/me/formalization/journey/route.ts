import { jsonError } from "@/server/http/errors";
import { requireRoles } from "@/server/http/roleAuth";
import { getMyJourney } from "@/server/services/journeyService";

export async function GET(request: Request) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    return Response.json(await getMyJourney(user.id));
  } catch (error) {
    return jsonError(error);
  }
}
