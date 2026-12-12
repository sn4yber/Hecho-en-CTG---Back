import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import { uploadRnt } from "@/server/services/journeyService";
import { rntUploadSchema } from "@/shared/schemas/formalization";

export async function POST(request: Request) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    const input = await parseBody(request, rntUploadSchema);

    return Response.json(await uploadRnt(user.id, input), { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
