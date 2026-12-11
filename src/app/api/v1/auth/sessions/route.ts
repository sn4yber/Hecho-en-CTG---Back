import { jsonError } from "@/server/http/errors";
import { requireSession } from "@/server/http/roleAuth";
import { getSessions } from "@/server/services/authService";

export async function GET(request: Request) {
  try {
    const { user, sessionId } = await requireSession(request);
    return Response.json({ sessions: await getSessions(user.id, sessionId) });
  } catch (error) {
    return jsonError(error);
  }
}
