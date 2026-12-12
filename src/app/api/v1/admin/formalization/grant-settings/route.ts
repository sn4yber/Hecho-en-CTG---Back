import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import {
  getGrantSettingsForAdmin,
  updateGrantSettingsForAdmin,
} from "@/server/services/grantService";
import { grantSettingsSchema } from "@/shared/schemas/grants";

export async function GET(request: Request) {
  try {
    await requireRoles(request, ["ADMIN", "AUDITOR"]);
    return Response.json(await getGrantSettingsForAdmin());
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireRoles(request, ["ADMIN"]);
    const input = await parseBody(request, grantSettingsSchema);

    return Response.json(await updateGrantSettingsForAdmin(user.id, input));
  } catch (error) {
    return jsonError(error);
  }
}
