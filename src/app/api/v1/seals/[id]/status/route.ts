import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import { changeSealStatus } from "@/server/services/sealService";
import { sealStatusSchema } from "@/shared/schemas/seals";

const sealIdSchema = z.uuid();

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireRoles(request, ["HOST"]);
    const { id } = await params;

    if (!sealIdSchema.safeParse(id).success) {
      throw new HttpError(400, "El id del sello debe ser un UUID válido");
    }

    const input = await parseBody(request, sealStatusSchema);
    return Response.json(await changeSealStatus(user.id, id, input));
  } catch (error) {
    return jsonError(error);
  }
}
