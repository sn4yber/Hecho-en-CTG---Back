import { getClientInfo } from "@/server/http/clientInfo";
import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireSession } from "@/server/http/roleAuth";
import { changePassword } from "@/server/services/authService";
import { changePasswordSchema } from "@/shared/schemas/auth";

export async function POST(request: Request) {
  try {
    const { user, sessionId } = await requireSession(request);
    const input = await parseBody(request, changePasswordSchema);

    await changePassword(user.id, sessionId, input, getClientInfo(request));
    return new Response(null, { status: 204 });
  } catch (error) {
    return jsonError(error);
  }
}
