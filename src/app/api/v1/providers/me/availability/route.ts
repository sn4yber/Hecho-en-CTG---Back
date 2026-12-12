import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import {
  addMyAvailability,
  getMyAvailability,
} from "@/server/services/availabilityService";
import { availabilityCreateSchema } from "@/shared/schemas/availability";

export async function GET(request: Request) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    return Response.json(await getMyAvailability(user.id));
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    const input = await parseBody(request, availabilityCreateSchema);

    return Response.json(await addMyAvailability(user.id, input), {
      status: 201,
    });
  } catch (error) {
    return jsonError(error);
  }
}
