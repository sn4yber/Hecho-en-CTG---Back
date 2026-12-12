import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { getPublicAvailability } from "@/server/services/availabilityService";

const providerIdSchema = z.uuid();

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!providerIdSchema.safeParse(id).success) {
      throw new HttpError(400, "El id del prestador debe ser un UUID válido");
    }

    return Response.json(await getPublicAvailability(id));
  } catch (error) {
    return jsonError(error);
  }
}
