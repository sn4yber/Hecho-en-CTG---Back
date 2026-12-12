import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import { resolveSealAppeal } from "@/server/services/sealAppealService";

const sealIdSchema = z.uuid();
const resolutionSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  resolution: z.string().trim().max(1000).optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireRoles(request, ["ADMIN"]);
    const { id } = await params;

    if (!sealIdSchema.safeParse(id).success) {
      throw new HttpError(400, "El id del sello debe ser un UUID válido");
    }

    const input = await parseBody(request, resolutionSchema);
    return Response.json(await resolveSealAppeal(user.id, id, input));
  } catch (error) {
    return jsonError(error);
  }
}
