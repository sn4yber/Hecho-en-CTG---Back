import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import { reviewProviderPrice } from "@/server/services/providerService";

const providerIdSchema = z.uuid();
const reviewSchema = z.object({ approved: z.boolean() });

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireRoles(request, ["ADMIN"]);
    const { id } = await params;

    if (!providerIdSchema.safeParse(id).success) {
      throw new HttpError(400, "El id del prestador debe ser un UUID válido");
    }

    const input = await parseBody(request, reviewSchema);
    return Response.json(
      await reviewProviderPrice(user.id, id, input.approved),
    );
  } catch (error) {
    return jsonError(error);
  }
}
