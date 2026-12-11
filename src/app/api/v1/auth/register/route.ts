import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { register } from "@/server/services/authService";
import { registrationSchema } from "@/shared/schemas/auth";

export async function POST(request: Request) {
  try {
    const input = await parseBody(request, registrationSchema);
    const result = await register(input, request.headers.get("user-agent"));
    return Response.json(result, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
