import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import { updateAdminTrainingModule } from "@/server/services/trainingService";
import { trainingModuleUpdateSchema } from "@/shared/schemas/training";

const moduleIdSchema = z.uuid();

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireRoles(request, ["ADMIN"]);
    const { id } = await params;

    if (!moduleIdSchema.safeParse(id).success) {
      throw new HttpError(400, "El id del módulo debe ser un UUID válido");
    }

    const input = await parseBody(request, trainingModuleUpdateSchema);
    return Response.json(await updateAdminTrainingModule(user.id, id, input));
  } catch (error) {
    return jsonError(error);
  }
}
