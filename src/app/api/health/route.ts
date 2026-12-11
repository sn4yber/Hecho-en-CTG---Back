import { healthController } from "@/server/controllers/healthController";
import { jsonError } from "@/server/http/errors";

export async function GET() {
  try {
    return Response.json(healthController());
  } catch (error) {
    return jsonError(error);
  }
}
