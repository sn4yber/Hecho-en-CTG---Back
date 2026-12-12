import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import { createBookingForTourist } from "@/server/services/bookingService";
import { createBookingSchema } from "@/shared/schemas/bookings";

export async function POST(request: Request) {
  try {
    const user = await requireRoles(request, ["TOURIST"]);
    const input = await parseBody(request, createBookingSchema);

    return Response.json(await createBookingForTourist(user.id, input), {
      status: 201,
    });
  } catch (error) {
    return jsonError(error);
  }
}
