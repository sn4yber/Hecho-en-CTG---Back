import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { requireRoles } from "@/server/http/roleAuth";
import { setBookingFinalAmountForProvider } from "@/server/services/bookingService";
import { finalAmountSchema } from "@/shared/schemas/bookings";

const bookingIdSchema = z.uuid();

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireRoles(request, ["PROVIDER"]);
    const { id } = await params;

    if (!bookingIdSchema.safeParse(id).success) {
      throw new HttpError(400, "El id de la reserva debe ser un UUID válido");
    }

    const input = await parseBody(request, finalAmountSchema);
    return Response.json(
      await setBookingFinalAmountForProvider(user.id, id, input),
    );
  } catch (error) {
    return jsonError(error);
  }
}
