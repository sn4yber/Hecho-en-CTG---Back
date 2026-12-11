import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { parseQuery } from "@/server/http/parseQuery";
import { getProviderReviews } from "@/server/services/reviewService";
import { providerReviewsQuerySchema } from "@/shared/schemas/reviews";

const providerIdSchema = z.uuid();

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;

    if (!providerIdSchema.safeParse(id).success) {
      throw new HttpError(400, "El id del prestador debe ser un UUID válido");
    }

    const query = parseQuery(request, providerReviewsQuerySchema);
    return Response.json(await getProviderReviews(id, query));
  } catch (error) {
    return jsonError(error);
  }
}
