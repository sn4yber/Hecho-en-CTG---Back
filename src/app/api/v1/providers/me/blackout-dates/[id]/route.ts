import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { requireRoles } from "@/server/http/roleAuth";
import { deleteMyBlackoutDate } from "@/server/services/availabilityService";

const blackoutIdSchema = z.uuid();

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    const { id } = await params;

    if (!blackoutIdSchema.safeParse(id).success) {
      throw new HttpError(400, "El id de la fecha debe ser un UUID válido");
    }

    return Response.json(await deleteMyBlackoutDate(user.id, id));
  } catch (error) {
    return jsonError(error);
  }
}
