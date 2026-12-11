import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireAuthenticatedUser, requireSession } from "@/server/http/roleAuth";
import { updateProfile } from "@/server/services/authService";
import { updateProfileSchema } from "@/shared/schemas/auth";

export async function GET(request: Request) {
  try {
    const user = await requireAuthenticatedUser(request);
    return Response.json({ user });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const { user } = await requireSession(request);
    const input = await parseBody(request, updateProfileSchema);

    return Response.json({ user: await updateProfile(user.id, input) });
  } catch (error) {
    return jsonError(error);
  }
}
