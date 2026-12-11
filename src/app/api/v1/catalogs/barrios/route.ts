import { jsonError } from "@/server/http/errors";
import { getNeighborhoodCatalog } from "@/server/services/catalogService";

export async function GET() {
  try {
    return Response.json(await getNeighborhoodCatalog());
  } catch (error) {
    return jsonError(error);
  }
}
