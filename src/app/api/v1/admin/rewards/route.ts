import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { parseQuery } from "@/server/http/parseQuery";
import { requireRoles } from "@/server/http/roleAuth";
import {
  createAdminReward,
  getAdminRewards,
} from "@/server/services/rewardService";
import {
  rewardCreateSchema,
  rewardQuerySchema,
} from "@/shared/schemas/rewards";

export async function GET(request: Request) {
  try {
    await requireRoles(request, ["ADMIN", "AUDITOR"]);
    const query = parseQuery(request, rewardQuerySchema);

    return Response.json(await getAdminRewards(query));
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireRoles(request, ["ADMIN"]);
    const input = await parseBody(request, rewardCreateSchema);

    return Response.json(await createAdminReward(user.id, input), {
      status: 201,
    });
  } catch (error) {
    return jsonError(error);
  }
}
