import { jsonError } from "@/server/http/errors";
import { requireRoles } from "@/server/http/roleAuth";
import { startFormalization } from "@/server/services/providerLevelService";

export async function POST(request: Request) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    return Response.json(await startFormalization(user.id));
  } catch (error) {
    return jsonError(error);
  }
}
