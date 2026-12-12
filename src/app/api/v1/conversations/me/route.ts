import { jsonError } from "@/server/http/errors";
import { parseQuery } from "@/server/http/parseQuery";
import { requireRoles } from "@/server/http/roleAuth";
import { getMyConversations } from "@/server/services/conversationService";
import { conversationListQuerySchema } from "@/shared/schemas/conversations";

export async function GET(request: Request) {
  try {
    const user = await requireRoles(request, ["TOURIST"]);
    const query = parseQuery(request, conversationListQuerySchema);

    return Response.json(await getMyConversations(user.id, query));
  } catch (error) {
    return jsonError(error);
  }
}
