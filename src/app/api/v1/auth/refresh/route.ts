import { getClientInfo } from "@/server/http/clientInfo";
import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { refresh } from "@/server/services/authService";
import { refreshTokenSchema } from "@/shared/schemas/auth";

export async function POST(request: Request) {
  try {
    const input = await parseBody(request, refreshTokenSchema);
    return Response.json(await refresh(input, getClientInfo(request)));
  } catch (error) {
    return jsonError(error);
  }
}
