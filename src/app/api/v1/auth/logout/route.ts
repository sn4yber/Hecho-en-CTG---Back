import { getClientInfo } from "@/server/http/clientInfo";
import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { logout } from "@/server/services/authService";
import { refreshTokenSchema } from "@/shared/schemas/auth";

export async function POST(request: Request) {
  try {
    const input = await parseBody(request, refreshTokenSchema);
    await logout(input, getClientInfo(request));
    return new Response(null, { status: 204 });
  } catch (error) {
    return jsonError(error);
  }
}
