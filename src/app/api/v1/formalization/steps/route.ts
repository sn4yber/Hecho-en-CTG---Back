import { jsonError } from "@/server/http/errors";
import { getFormalizationSteps } from "@/server/services/formalizationService";

export async function GET() {
  try {
    return Response.json(await getFormalizationSteps());
  } catch (error) {
    return jsonError(error);
  }
}
