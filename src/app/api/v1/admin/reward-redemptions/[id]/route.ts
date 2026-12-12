import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import { reviewRedemption } from "@/server/services/rewardService";
import { redemptionReviewSchema } from "@/shared/schemas/rewards";

const redemptionIdSchema = z.uuid();

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireRoles(request, ["ADMIN"]);
    const { id } = await params;

    if (!redemptionIdSchema.safeParse(id).success) {
      throw new HttpError(400, "El id del canje debe ser un UUID válido");
    }

    const input = await parseBody(request, redemptionReviewSchema);
    return Response.json(await reviewRedemption(user.id, id, input));
  } catch (error) {
    return jsonError(error);
  }
}
