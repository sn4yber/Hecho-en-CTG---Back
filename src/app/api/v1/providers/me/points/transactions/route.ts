import { jsonError } from "@/server/http/errors";
import { parseQuery } from "@/server/http/parseQuery";
import { requireRoles } from "@/server/http/roleAuth";
import { getMyTransactions } from "@/server/services/pointService";
import { pointTransactionsQuerySchema } from "@/shared/schemas/points";

export async function GET(request: Request) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    const query = parseQuery(request, pointTransactionsQuerySchema);

    return Response.json(await getMyTransactions(user.id, query));
  } catch (error) {
    return jsonError(error);
  }
}
