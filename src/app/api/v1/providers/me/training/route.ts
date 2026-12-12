import { jsonError } from "@/server/http/errors";
import { requireRoles } from "@/server/http/roleAuth";
import { getMyTraining } from "@/server/services/trainingService";

export async function GET(request: Request) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    return Response.json(await getMyTraining(user.id));
  } catch (error) {
    return jsonError(error);
  }
}
