import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import {
  getMyProvider,
  updateMyProvider,
} from "@/server/services/providerService";
import { updateProviderSchema } from "@/shared/schemas/providers";

export async function GET(request: Request) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    return Response.json(await getMyProvider(user.id));
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    const input = await parseBody(request, updateProviderSchema);

    return Response.json(await updateMyProvider(user.id, input));
  } catch (error) {
    return jsonError(error);
  }
}
