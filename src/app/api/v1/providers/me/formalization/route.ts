import { jsonError } from "@/server/http/errors";
import { requireRoles } from "@/server/http/roleAuth";
import { getMyFormalization } from "@/server/services/formalizationService";

export async function GET(request: Request) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    return Response.json(await getMyFormalization(user.id));
  } catch (error) {
    return jsonError(error);
  }
}
