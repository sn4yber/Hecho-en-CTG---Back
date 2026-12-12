import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import { updateMyTraining } from "@/server/services/trainingService";
import { trainingProgressSchema } from "@/shared/schemas/training";

const moduleIdSchema = z.uuid();

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ moduleId: string }> },
) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    const { moduleId } = await params;

    if (!moduleIdSchema.safeParse(moduleId).success) {
      throw new HttpError(400, "El id del módulo debe ser un UUID válido");
    }

    const input = await parseBody(request, trainingProgressSchema);
    return Response.json(await updateMyTraining(user.id, moduleId, input));
  } catch (error) {
    return jsonError(error);
  }
}
