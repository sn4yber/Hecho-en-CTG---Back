import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import {
  getHostComplaintDetail,
  resolveComplaintAsHost,
} from "@/server/services/complaintService";
import { resolveComplaintSchema } from "@/shared/schemas/complaints";

const complaintIdSchema = z.uuid();

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireRoles(request, ["HOST"]);
    const { id } = await params;

    if (!complaintIdSchema.safeParse(id).success) {
      throw new HttpError(400, "El id de la queja debe ser un UUID válido");
    }

    return Response.json(await getHostComplaintDetail(user.id, id));
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireRoles(request, ["HOST"]);
    const { id } = await params;

    if (!complaintIdSchema.safeParse(id).success) {
      throw new HttpError(400, "El id de la queja debe ser un UUID válido");
    }

    const input = await parseBody(request, resolveComplaintSchema);
    return Response.json(await resolveComplaintAsHost(user.id, id, input));
  } catch (error) {
    return jsonError(error);
  }
}
