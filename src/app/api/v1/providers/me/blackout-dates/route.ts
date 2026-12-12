import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import { addMyBlackoutDate } from "@/server/services/availabilityService";
import { blackoutDateCreateSchema } from "@/shared/schemas/availability";

export async function POST(request: Request) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    const input = await parseBody(request, blackoutDateCreateSchema);

    return Response.json(await addMyBlackoutDate(user.id, input), {
      status: 201,
    });
  } catch (error) {
    return jsonError(error);
  }
}
