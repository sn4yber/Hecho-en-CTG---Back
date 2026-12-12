import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import { createComplaint } from "@/server/services/complaintService";
import { createComplaintSchema } from "@/shared/schemas/complaints";

export async function POST(request: Request) {
  try {
    const user = await requireRoles(request, ["TOURIST", "HOST"]);
    const input = await parseBody(request, createComplaintSchema);

    return Response.json(await createComplaint(user, input), { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
