import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import {
  getPlatformFeeConfig,
  updatePlatformFeeConfig,
} from "@/server/services/platformFeeService";
import { platformFeeConfigSchema } from "@/shared/schemas/platformFees";

export async function GET(request: Request) {
  try {
    await requireRoles(request, ["ADMIN", "AUDITOR"]);
    return Response.json(await getPlatformFeeConfig());
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireRoles(request, ["ADMIN"]);
    const input = await parseBody(request, platformFeeConfigSchema);

    return Response.json(await updatePlatformFeeConfig(user.id, input));
  } catch (error) {
    return jsonError(error);
  }
}
