import { jsonError } from "@/server/http/errors";
import { parseQuery } from "@/server/http/parseQuery";
import { requireRoles } from "@/server/http/roleAuth";
import { getMyBookings } from "@/server/services/bookingService";
import { bookingListQuerySchema } from "@/shared/schemas/bookings";

export async function GET(request: Request) {
  try {
    const user = await requireRoles(request, ["TOURIST"]);
    const query = parseQuery(request, bookingListQuerySchema);

    return Response.json(await getMyBookings(user.id, query));
  } catch (error) {
    return jsonError(error);
  }
}
