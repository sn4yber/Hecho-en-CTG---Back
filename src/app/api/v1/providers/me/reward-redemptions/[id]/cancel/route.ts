import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { requireRoles } from "@/server/http/roleAuth";
import { cancelMyRedemption } from "@/server/services/rewardService";

const redemptionIdSchema = z.uuid();

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    const { id } = await params;

    if (!redemptionIdSchema.safeParse(id).success) {
      throw new HttpError(400, "El id del canje debe ser un UUID válido");
    }

    return Response.json(await cancelMyRedemption(user.id, id));
  } catch (error) {
    return jsonError(error);
  }
}
