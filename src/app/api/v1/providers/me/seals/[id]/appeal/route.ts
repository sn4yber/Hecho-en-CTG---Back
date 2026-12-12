import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import { createAppeal } from "@/server/services/sealAppealService";

const sealIdSchema = z.uuid();
const appealSchema = z.object({
  reason: z.string().trim().min(10).max(1000),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    const { id } = await params;

    if (!sealIdSchema.safeParse(id).success) {
      throw new HttpError(400, "El id del sello debe ser un UUID válido");
    }

    const input = await parseBody(request, appealSchema);
    return Response.json(await createAppeal(user.id, id, input.reason), {
      status: 201,
    });
  } catch (error) {
    return jsonError(error);
  }
}
