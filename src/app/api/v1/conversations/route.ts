import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import { startMyConversation } from "@/server/services/conversationService";
import { startConversationSchema } from "@/shared/schemas/conversations";

export async function POST(request: Request) {
  try {
    const user = await requireRoles(request, ["TOURIST"]);
    const input = await parseBody(request, startConversationSchema);

    return Response.json(await startMyConversation(user.id, input), {
      status: 201,
    });
  } catch (error) {
    return jsonError(error);
  }
}
