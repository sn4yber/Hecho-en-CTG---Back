import { z } from "zod";

import { jsonError } from "@/server/http/errors";
import { parseQuery } from "@/server/http/parseQuery";
import { requireRoles } from "@/server/http/roleAuth";
import {
  buildChatbotSystemPrompt,
  CHATBOT_PROMPT_VERSION,
} from "@/server/chatbot/prompt";

const promptQuerySchema = z.object({
  role: z
    .enum(["ANONYMOUS", "TOURIST", "PROVIDER", "HOST", "ADMIN", "AUDITOR"])
    .default("ANONYMOUS"),
  name: z.string().trim().max(100).optional(),
  barrio: z.string().trim().max(100).optional(),
});

/**
 * Endpoint de inspección del prompt. No llama a Gemini ni a ningún modelo.
 * Sirve para revisar el texto exacto que se enviará al chatbot.
 */
export async function GET(request: Request) {
  try {
    await requireRoles(request, ["ADMIN", "AUDITOR"]);
    const query = parseQuery(request, promptQuerySchema);

    return Response.json({
      version: CHATBOT_PROMPT_VERSION,
      prompt: buildChatbotSystemPrompt({
        role: query.role,
        userName: query.name ?? null,
        neighborhood: query.barrio ?? null,
      }),
    });
  } catch (error) {
    return jsonError(error);
  }
}
