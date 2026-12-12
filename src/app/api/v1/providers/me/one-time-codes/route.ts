import { jsonError } from "@/server/http/errors";
import { requireRoles } from "@/server/http/roleAuth";
import { createWalkInCode } from "@/server/services/oneTimeCodeService";

export async function POST(request: Request) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    return Response.json(await createWalkInCode(user.id), { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
