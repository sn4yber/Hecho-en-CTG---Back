import { jsonError } from "@/server/http/errors";
import { parseQuery } from "@/server/http/parseQuery";
import { requireRoles } from "@/server/http/roleAuth";
import { getHostLeaderboard } from "@/server/services/positioningService";
import { leaderboardQuerySchema } from "@/shared/schemas/positioning";

export async function GET(request: Request) {
  try {
    const user = await requireRoles(request, ["HOST"]);
    const query = parseQuery(request, leaderboardQuerySchema);

    return Response.json(await getHostLeaderboard(user.id, query.limit));
  } catch (error) {
    return jsonError(error);
  }
}
