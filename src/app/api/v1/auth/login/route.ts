import { getClientInfo } from "@/server/http/clientInfo";
import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { login } from "@/server/services/authService";
import { loginSchema } from "@/shared/schemas/auth";

export async function POST(request: Request) {
  try {
    const input = await parseBody(request, loginSchema);
    return Response.json(await login(input, getClientInfo(request)));
  } catch (error) {
    return jsonError(error);
  }
}
