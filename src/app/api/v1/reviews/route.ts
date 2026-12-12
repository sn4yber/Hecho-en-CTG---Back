import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { getOptionalUser } from "@/server/http/roleAuth";
import { createReview } from "@/server/services/reviewService";
import { createReviewSchema } from "@/shared/schemas/reviews";

export async function POST(request: Request) {
  try {
    const user = await getOptionalUser(request);
    const input = await parseBody(request, createReviewSchema);

    return Response.json(await createReview(user, input), { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
