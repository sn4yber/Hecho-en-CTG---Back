import { jsonError } from "@/server/http/errors";
import { parseQuery } from "@/server/http/parseQuery";
import { requireRoles } from "@/server/http/roleAuth";
import { getAdminRedemptions } from "@/server/services/rewardService";
import { redemptionQuerySchema } from "@/shared/schemas/rewards";

export async function GET(request: Request) {
  try {
    await requireRoles(request, ["ADMIN", "AUDITOR"]);
    const query = parseQuery(request, redemptionQuerySchema);

    return Response.json(await getAdminRedemptions(query));
  } catch (error) {
    return jsonError(error);
  }
}
