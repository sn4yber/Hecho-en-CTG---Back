import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import { updateMyFormalization } from "@/server/services/formalizationService";
import { updateFormalizationSchema } from "@/shared/schemas/formalization";

const stepIdSchema = z.uuid();

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ stepId: string }> },
) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    const { stepId } = await params;

    if (!stepIdSchema.safeParse(stepId).success) {
      throw new HttpError(400, "El id del paso debe ser un UUID válido");
    }

    const input = await parseBody(request, updateFormalizationSchema);
    return Response.json(await updateMyFormalization(user.id, stepId, input));
  } catch (error) {
    return jsonError(error);
  }
}
