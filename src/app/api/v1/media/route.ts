import { jsonError } from "@/server/http/errors";
import { requireRoles } from "@/server/http/roleAuth";
import { uploadMedia } from "@/server/services/mediaService";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const user = await requireRoles(request, ["TOURIST", "PROVIDER", "HOST"]);
    const formData = await request.formData();

    return Response.json(await uploadMedia(user, formData), { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
