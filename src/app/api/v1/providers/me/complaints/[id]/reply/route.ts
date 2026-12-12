import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import { replyToComplaintAsProvider } from "@/server/services/complaintService";

const complaintIdSchema = z.uuid();
const replySchema = z.object({
  reply: z.string().trim().min(5).max(1000),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    const { id } = await params;

    if (!complaintIdSchema.safeParse(id).success) {
      throw new HttpError(400, "El id de la queja debe ser un UUID válido");
    }

    const input = await parseBody(request, replySchema);
    return Response.json(await replyToComplaintAsProvider(user.id, id, input.reply));
  } catch (error) {
    return jsonError(error);
  }
}
