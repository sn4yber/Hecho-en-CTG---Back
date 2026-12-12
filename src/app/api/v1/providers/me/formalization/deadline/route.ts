import { jsonError } from "@/server/http/errors";
import { requireRoles } from "@/server/http/roleAuth";
import { getFormalizationDeadline } from "@/server/services/providerLevelService";

export async function GET(request: Request) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    return Response.json(await getFormalizationDeadline(user.id));
  } catch (error) {
    return jsonError(error);
  }
}
