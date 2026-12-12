import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { getPublicProviderDetail } from "@/server/services/providerService";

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

    return Response.json(await getPublicProviderDetail(id));
  } catch (error) {
    return jsonError(error);
  }
}
