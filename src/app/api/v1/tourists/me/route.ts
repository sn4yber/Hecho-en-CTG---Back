import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import {
  getMyTouristProfile,
  updateMyTouristProfile,
} from "@/server/services/touristService";
import { touristOnboardingUpdateSchema } from "@/shared/schemas/tourists";

export async function GET(request: Request) {
  try {
    const user = await requireRoles(request, ["TOURIST"]);
    return Response.json(await getMyTouristProfile(user.id));
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireRoles(request, ["TOURIST"]);
    const input = await parseBody(request, touristOnboardingUpdateSchema);

    return Response.json(await updateMyTouristProfile(user.id, input));
  } catch (error) {
    return jsonError(error);
  }
}
