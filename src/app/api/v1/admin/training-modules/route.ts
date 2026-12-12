import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import {
  createAdminTrainingModule,
  getAdminTrainingModules,
} from "@/server/services/trainingService";
import { trainingModuleCreateSchema } from "@/shared/schemas/training";

export async function GET(request: Request) {
  try {
    await requireRoles(request, ["ADMIN", "AUDITOR"]);
    return Response.json(await getAdminTrainingModules());
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireRoles(request, ["ADMIN"]);
    const input = await parseBody(request, trainingModuleCreateSchema);

    return Response.json(await createAdminTrainingModule(user.id, input), {
      status: 201,
    });
  } catch (error) {
    return jsonError(error);
  }
}
