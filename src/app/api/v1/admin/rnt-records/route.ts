import { jsonError } from "@/server/http/errors";
import { parseQuery } from "@/server/http/parseQuery";
import { requireRoles } from "@/server/http/roleAuth";
import { getRntList } from "@/server/services/journeyService";
import { rntQuerySchema } from "@/shared/schemas/formalization";

export async function GET(request: Request) {
  try {
    await requireRoles(request, ["ADMIN", "AUDITOR"]);
    const query = parseQuery(request, rntQuerySchema);

    return Response.json(await getRntList(query));
  } catch (error) {
    return jsonError(error);
  }
}
