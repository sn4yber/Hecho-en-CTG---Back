import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { requireRoles } from "@/server/http/roleAuth";
import { getAdminTourist } from "@/server/services/touristService";

const touristIdSchema = z.uuid();

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireRoles(request, ["ADMIN", "AUDITOR"]);
    const { id } = await params;

    if (!touristIdSchema.safeParse(id).success) {
      throw new HttpError(400, "El id del turista debe ser un UUID válido");
    }

    return Response.json(await getAdminTourist(id));
  } catch (error) {
    return jsonError(error);
  }
}
