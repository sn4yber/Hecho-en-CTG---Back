import { jsonError } from "@/server/http/errors";
import { requireRoles } from "@/server/http/roleAuth";
import { getFormalizationFunnel } from "@/server/services/journeyService";

export async function GET(request: Request) {
  try {
    await requireRoles(request, ["ADMIN", "AUDITOR"]);
    return Response.json(await getFormalizationFunnel());
  } catch (error) {
    return jsonError(error);
  }
}
