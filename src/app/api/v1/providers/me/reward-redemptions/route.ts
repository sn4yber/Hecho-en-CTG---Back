import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { parseQuery } from "@/server/http/parseQuery";
import { requireRoles } from "@/server/http/roleAuth";
import {
  getMyRedemptions,
  requestRedemption,
} from "@/server/services/rewardService";
import {
  redemptionCreateSchema,
  redemptionQuerySchema,
} from "@/shared/schemas/rewards";

export async function GET(request: Request) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    const query = parseQuery(request, redemptionQuerySchema);

    return Response.json(await getMyRedemptions(user.id, query));
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    const input = await parseBody(request, redemptionCreateSchema);

    const result = await requestRedemption(user.id, input);
    return Response.json(result, { status: result.created ? 201 : 200 });
  } catch (error) {
    return jsonError(error);
  }
}
