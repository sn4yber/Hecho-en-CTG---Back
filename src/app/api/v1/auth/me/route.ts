import { jsonError } from "@/server/http/errors";
import { requireAuthenticatedUser } from "@/server/http/roleAuth";

export async function GET(request: Request) {
  try {
    const user = await requireAuthenticatedUser(request);
    return Response.json({ user });
  } catch (error) {
    return jsonError(error);
  }
}
