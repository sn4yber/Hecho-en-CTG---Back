import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import {
  getCommissionSettings,
  updateCommissionSettings,
} from "@/server/services/commissionService";
import { commissionSettingsSchema } from "@/shared/schemas/commissions";

export async function GET(request: Request) {
  try {
    await requireRoles(request, ["ADMIN", "AUDITOR"]);
    return Response.json(await getCommissionSettings());
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireRoles(request, ["ADMIN"]);
    const input = await parseBody(request, commissionSettingsSchema);

    return Response.json(await updateCommissionSettings(user.id, input));
  } catch (error) {
    return jsonError(error);
  }
}
