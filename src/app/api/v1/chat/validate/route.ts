import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import { chatReplySchema } from "@/shared/schemas/chat";

/**
 * Valida una salida de modelo contra el contrato del chatbot.
 * No llama a Gemini: sirve para probar flujos y respuestas antes de conectar
 * el modelo real.
 */
export async function POST(request: Request) {
  try {
    await requireRoles(request, ["ADMIN", "AUDITOR"]);
    const input = await parseBody(request, chatReplySchema);

    return Response.json({ valid: true, data: input });
  } catch (error) {
    return jsonError(error);
  }
}
