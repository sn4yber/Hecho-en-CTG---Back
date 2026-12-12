import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import { changeBookingStatus } from "@/server/services/bookingService";
import { bookingStatusSchema } from "@/shared/schemas/bookings";

const bookingIdSchema = z.uuid();

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireRoles(request, ["TOURIST", "PROVIDER"]);
    const { id } = await params;

    if (!bookingIdSchema.safeParse(id).success) {
      throw new HttpError(400, "El id de la reserva debe ser un UUID válido");
    }

    const input = await parseBody(request, bookingStatusSchema);
    return Response.json(await changeBookingStatus(user, id, input));
  } catch (error) {
    return jsonError(error);
  }
}
