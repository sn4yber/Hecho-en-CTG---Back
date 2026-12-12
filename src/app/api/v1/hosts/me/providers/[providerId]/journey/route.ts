import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { requireRoles } from "@/server/http/roleAuth";
import { getHostProviderJourney } from "@/server/services/journeyService";

const providerIdSchema = z.uuid();

export async function GET(
  request: Request,
  { params }: { params: Promise<{ providerId: string }> },
) {
  try {
    const user = await requireRoles(request, ["HOST"]);
    const { providerId } = await params;

    if (!providerIdSchema.safeParse(providerId).success) {
      throw new HttpError(400, "El id del prestador debe ser un UUID válido");
    }

    return Response.json(await getHostProviderJourney(user.id, providerId));
  } catch (error) {
    return jsonError(error);
  }
}
