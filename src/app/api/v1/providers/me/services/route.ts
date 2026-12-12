import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import {
  createMyService,
  getMyServices,
} from "@/server/services/providerServiceService";
import { providerServiceCreateSchema } from "@/shared/schemas/providerServices";

export async function GET(request: Request) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    return Response.json(await getMyServices(user.id));
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    const input = await parseBody(request, providerServiceCreateSchema);

    return Response.json(await createMyService(user.id, input), {
      status: 201,
    });
  } catch (error) {
    return jsonError(error);
  }
}
