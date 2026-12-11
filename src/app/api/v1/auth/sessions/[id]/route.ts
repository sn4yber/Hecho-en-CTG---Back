import { z } from "zod";

import { getClientInfo } from "@/server/http/clientInfo";
import { HttpError, jsonError } from "@/server/http/errors";
import { requireSession } from "@/server/http/roleAuth";
import { revokeSession } from "@/server/services/authService";

const sessionIdSchema = z.uuid();

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { user } = await requireSession(request);
    const { id } = await params;

    if (!sessionIdSchema.safeParse(id).success) {
      throw new HttpError(400, "El id de la sesión debe ser un UUID válido");
    }

    await revokeSession(user.id, id, getClientInfo(request));
    return new Response(null, { status: 204 });
  } catch (error) {
    return jsonError(error);
  }
}
