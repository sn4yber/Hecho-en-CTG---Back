import { jsonError } from "@/server/http/errors";
import { parseQuery } from "@/server/http/parseQuery";
import { getPublishedSuccessCases } from "@/server/services/successCaseService";
import { successCasePublicQuerySchema } from "@/shared/schemas/successCases";

export async function GET(request: Request) {
  try {
    const query = parseQuery(request, successCasePublicQuerySchema);
    return Response.json(await getPublishedSuccessCases(query));
  } catch (error) {
    return jsonError(error);
  }
}
