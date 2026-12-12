import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import {
  getAdminGrant,
  transitionGrant,
} from "@/server/services/grantService";
import { grantTransitionSchema } from "@/shared/schemas/grants";

const grantIdSchema = z.uuid();

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireRoles(request, ["ADMIN", "AUDITOR"]);
    const { id } = await params;

    if (!grantIdSchema.safeParse(id).success) {
      throw new HttpError(400, "El id del bono debe ser un UUID válido");
    }

    return Response.json(await getAdminGrant(id));
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireRoles(request, ["ADMIN"]);
    const { id } = await params;

    if (!grantIdSchema.safeParse(id).success) {
      throw new HttpError(400, "El id del bono debe ser un UUID válido");
    }

    const input = await parseBody(request, grantTransitionSchema);
    return Response.json(await transitionGrant(user.id, id, input));
  } catch (error) {
    return jsonError(error);
  }
}
