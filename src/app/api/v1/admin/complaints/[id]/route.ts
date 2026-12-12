import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { requireRoles } from "@/server/http/roleAuth";
import { getAdminComplaintDetail } from "@/server/services/complaintService";

const complaintIdSchema = z.uuid();

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireRoles(request, ["ADMIN", "AUDITOR"]);
    const { id } = await params;

    if (!complaintIdSchema.safeParse(id).success) {
      throw new HttpError(400, "El id de la queja debe ser un UUID válido");
    }

    return Response.json(await getAdminComplaintDetail(id));
  } catch (error) {
    return jsonError(error);
  }
}
