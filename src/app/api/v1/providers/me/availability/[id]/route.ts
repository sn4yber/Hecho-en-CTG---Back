import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import {
  deleteMyAvailability,
  updateMyAvailability,
} from "@/server/services/availabilityService";
import { availabilityUpdateSchema } from "@/shared/schemas/availability";

const availabilityIdSchema = z.uuid();

async function readId(params: Promise<{ id: string }>): Promise<string> {
  const { id } = await params;
  if (!availabilityIdSchema.safeParse(id).success) {
    throw new HttpError(400, "El id del horario debe ser un UUID válido");
  }
  return id;
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    const availabilityId = await readId(params);
    const input = await parseBody(request, availabilityUpdateSchema);

    return Response.json(
      await updateMyAvailability(user.id, availabilityId, input),
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    const availabilityId = await readId(params);

    return Response.json(await deleteMyAvailability(user.id, availabilityId));
  } catch (error) {
    return jsonError(error);
  }
}
