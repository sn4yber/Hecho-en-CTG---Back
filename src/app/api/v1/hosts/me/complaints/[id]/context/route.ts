import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import { addHostContextAsHost } from "@/server/services/complaintService";

const complaintIdSchema = z.uuid();
const contextSchema = z.object({
  context: z.string().trim().min(10).max(1000),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireRoles(request, ["HOST"]);
    const { id } = await params;

    if (!complaintIdSchema.safeParse(id).success) {
      throw new HttpError(400, "El id de la queja debe ser un UUID válido");
    }

    const input = await parseBody(request, contextSchema);
    return Response.json(
      await addHostContextAsHost(user.id, id, input.context),
    );
  } catch (error) {
    return jsonError(error);
  }
}
