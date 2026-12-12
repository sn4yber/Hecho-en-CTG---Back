import { jsonError } from "@/server/http/errors";
import { getPublicTrainingModules } from "@/server/services/trainingService";

export async function GET() {
  try {
    return Response.json(await getPublicTrainingModules());
  } catch (error) {
    return jsonError(error);
  }
}
