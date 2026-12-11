import { jsonError } from "@/server/http/errors";
import { getCategoryCatalog } from "@/server/services/catalogService";

export async function GET() {
  try {
    return Response.json(await getCategoryCatalog());
  } catch (error) {
    return jsonError(error);
  }
}
