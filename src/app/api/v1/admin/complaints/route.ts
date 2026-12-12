import { jsonError } from "@/server/http/errors";
import { parseQuery } from "@/server/http/parseQuery";
import { requireRoles } from "@/server/http/roleAuth";
import { getAdminComplaints } from "@/server/services/complaintService";
import { complaintQuerySchema } from "@/shared/schemas/complaints";

export async function GET(request: Request) {
  try {
    await requireRoles(request, ["ADMIN", "AUDITOR"]);
    const query = parseQuery(request, complaintQuerySchema);

    return Response.json(await getAdminComplaints(query));
  } catch (error) {
    return jsonError(error);
  }
}
