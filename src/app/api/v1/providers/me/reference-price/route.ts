import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import { proposeReferencePrice } from "@/server/services/providerService";
import { referencePriceSchema } from "@/shared/schemas/providers";

export async function PUT(request: Request) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    const input = await parseBody(request, referencePriceSchema);

    return Response.json(await proposeReferencePrice(user.id, input));
  } catch (error) {
    return jsonError(error);
  }
}
