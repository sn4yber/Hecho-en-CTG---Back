import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import { defineReferencePrice } from "@/server/services/providerService";
import { referencePriceSchema } from "@/shared/schemas/providers";

const providerIdSchema = z.uuid();

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ providerId: string }> },
) {
  try {
    const user = await requireRoles(request, ["HOST"]);
    const { providerId } = await params;

    if (!providerIdSchema.safeParse(providerId).success) {
      throw new HttpError(400, "El id del prestador debe ser un UUID válido");
    }

    const input = await parseBody(request, referencePriceSchema);
    return Response.json(await defineReferencePrice(user.id, providerId, input));
  } catch (error) {
    return jsonError(error);
  }
}
