import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import {
  deleteMyService,
  updateMyService,
} from "@/server/services/providerServiceService";
import { providerServiceUpdateSchema } from "@/shared/schemas/providerServices";

const serviceIdSchema = z.uuid();

async function readServiceId(
  params: Promise<{ id: string }>,
): Promise<string> {
  const { id } = await params;
  if (!serviceIdSchema.safeParse(id).success) {
    throw new HttpError(400, "El id del servicio debe ser un UUID válido");
  }
  return id;
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    const serviceId = await readServiceId(params);
    const input = await parseBody(request, providerServiceUpdateSchema);

    return Response.json(await updateMyService(user.id, serviceId, input));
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
    const serviceId = await readServiceId(params);

    return Response.json(await deleteMyService(user.id, serviceId));
  } catch (error) {
    return jsonError(error);
  }
}
