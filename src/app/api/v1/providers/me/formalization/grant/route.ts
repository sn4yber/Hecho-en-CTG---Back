import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import {
  cancelMyGrant,
  getMyGrant,
  requestMyGrant,
} from "@/server/services/grantService";
import { grantRequestSchema } from "@/shared/schemas/grants";

export async function GET(request: Request) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    return Response.json(await getMyGrant(user.id));
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    const input = await parseBody(request, grantRequestSchema);

    return Response.json(await requestMyGrant(user.id, input), {
      status: 201,
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    return Response.json(await cancelMyGrant(user.id));
  } catch (error) {
    return jsonError(error);
  }
}
