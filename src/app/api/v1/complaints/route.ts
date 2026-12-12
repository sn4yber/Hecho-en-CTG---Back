import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { getOptionalUser } from "@/server/http/roleAuth";
import { createComplaint } from "@/server/services/complaintService";
import { createComplaintSchema } from "@/shared/schemas/complaints";

export async function POST(request: Request) {
  try {
    const user = await getOptionalUser(request);
    const input = await parseBody(request, createComplaintSchema);

    return Response.json(await createComplaint(user, input), { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
