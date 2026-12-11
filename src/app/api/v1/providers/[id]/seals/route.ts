import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { parseOptionalBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import { grantSeal } from "@/server/services/sealService";
import { grantSealSchema } from "@/shared/schemas/seals";

const providerIdSchema = z.uuid();

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireRoles(request, ["HOST"]);
    const { id } = await params;

    if (!providerIdSchema.safeParse(id).success) {
      throw new HttpError(400, "El id del prestador debe ser un UUID válido");
    }

    const input = await parseOptionalBody(request, grantSealSchema);
    return Response.json(await grantSeal(user.id, id, input), { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
