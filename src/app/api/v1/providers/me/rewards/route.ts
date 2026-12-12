import { jsonError } from "@/server/http/errors";
import { requireRoles } from "@/server/http/roleAuth";
import { getAvailableRewards } from "@/server/services/rewardService";

export async function GET(request: Request) {
  try {
    await requireRoles(request, ["PROVIDER"]);
    return Response.json(await getAvailableRewards());
  } catch (error) {
    return jsonError(error);
  }
}
