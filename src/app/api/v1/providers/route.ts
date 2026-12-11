import { jsonError } from "@/server/http/errors";
import { parseQuery } from "@/server/http/parseQuery";
import { searchProviders } from "@/server/services/providerService";
import { providerSearchSchema } from "@/shared/schemas/providers";

export async function GET(request: Request) {
  try {
    const query = parseQuery(request, providerSearchSchema);
    return Response.json(await searchProviders(query));
  } catch (error) {
    return jsonError(error);
  }
}
