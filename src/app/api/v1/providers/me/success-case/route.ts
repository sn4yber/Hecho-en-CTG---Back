import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import {
  getMySuccessCase,
  saveMySuccessCase,
} from "@/server/services/successCaseService";
import { successCaseUpsertSchema } from "@/shared/schemas/successCases";

export async function GET(request: Request) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    return Response.json(await getMySuccessCase(user.id));
  } catch (error) {
    return jsonError(error);
  }
}

export async function PUT(request: Request) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    const input = await parseBody(request, successCaseUpsertSchema);

    return Response.json(await saveMySuccessCase(user.id, input));
  } catch (error) {
    return jsonError(error);
  }
}
