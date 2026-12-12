import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { parseQuery } from "@/server/http/parseQuery";
import { requireRoles } from "@/server/http/roleAuth";
import { createRule, getPointRules } from "@/server/services/pointService";
import {
  pointRuleCreateSchema,
  pointRuleQuerySchema,
} from "@/shared/schemas/points";

export async function GET(request: Request) {
  try {
    await requireRoles(request, ["ADMIN", "AUDITOR"]);
    const query = parseQuery(request, pointRuleQuerySchema);

    return Response.json(await getPointRules(query));
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireRoles(request, ["ADMIN"]);
    const input = await parseBody(request, pointRuleCreateSchema);

    return Response.json(await createRule(user.id, input), { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
