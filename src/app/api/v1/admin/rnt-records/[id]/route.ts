import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import { verifyRnt } from "@/server/services/journeyService";
import { rntVerifySchema } from "@/shared/schemas/formalization";

const rntIdSchema = z.uuid();

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireRoles(request, ["ADMIN"]);
    const { id } = await params;

    if (!rntIdSchema.safeParse(id).success) {
      throw new HttpError(400, "El id del RNT debe ser un UUID válido");
    }

    const input = await parseBody(request, rntVerifySchema);
    return Response.json(await verifyRnt(user.id, id, input));
  } catch (error) {
    return jsonError(error);
  }
}
