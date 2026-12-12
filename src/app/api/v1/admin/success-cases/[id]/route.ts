import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import { publishSuccessCase } from "@/server/services/successCaseService";
import { successCasePublishSchema } from "@/shared/schemas/successCases";

const successCaseIdSchema = z.uuid();

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireRoles(request, ["ADMIN"]);
    const { id } = await params;

    if (!successCaseIdSchema.safeParse(id).success) {
      throw new HttpError(400, "El id del caso debe ser un UUID válido");
    }

    const input = await parseBody(request, successCasePublishSchema);
    return Response.json(await publishSuccessCase(user.id, id, input));
  } catch (error) {
    return jsonError(error);
  }
}
