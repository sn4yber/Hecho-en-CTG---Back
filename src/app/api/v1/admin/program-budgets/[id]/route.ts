import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import { updateBudget } from "@/server/services/grantService";
import { programBudgetUpdateSchema } from "@/shared/schemas/grants";

const budgetIdSchema = z.uuid();

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireRoles(request, ["ADMIN"]);
    const { id } = await params;

    if (!budgetIdSchema.safeParse(id).success) {
      throw new HttpError(400, "El id del presupuesto debe ser un UUID válido");
    }

    const input = await parseBody(request, programBudgetUpdateSchema);
    return Response.json(await updateBudget(user.id, id, input));
  } catch (error) {
    return jsonError(error);
  }
}
