import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { getHostsForNeighborhood } from "@/server/services/catalogService";

const neighborhoodIdSchema = z.uuid();

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!neighborhoodIdSchema.safeParse(id).success) {
      throw new HttpError(400, "El id del barrio debe ser un UUID válido");
    }

    return Response.json(await getHostsForNeighborhood(id));
  } catch (error) {
    return jsonError(error);
  }
}
