import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import { updateAdminReward } from "@/server/services/rewardService";
import { rewardUpdateSchema } from "@/shared/schemas/rewards";

const rewardIdSchema = z.uuid();

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireRoles(request, ["ADMIN"]);
    const { id } = await params;

    if (!rewardIdSchema.safeParse(id).success) {
      throw new HttpError(400, "El id del beneficio debe ser un UUID válido");
    }

    const input = await parseBody(request, rewardUpdateSchema);
    return Response.json(await updateAdminReward(user.id, id, input));
  } catch (error) {
    return jsonError(error);
  }
}
