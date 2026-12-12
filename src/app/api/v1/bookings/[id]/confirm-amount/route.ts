import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { requireRoles } from "@/server/http/roleAuth";
import { confirmBookingAmountAsTourist } from "@/server/services/bookingService";

const bookingIdSchema = z.uuid();

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireRoles(request, ["TOURIST"]);
    const { id } = await params;

    if (!bookingIdSchema.safeParse(id).success) {
      throw new HttpError(400, "El id de la reserva debe ser un UUID válido");
    }

    return Response.json(await confirmBookingAmountAsTourist(user.id, id));
  } catch (error) {
    return jsonError(error);
  }
}
