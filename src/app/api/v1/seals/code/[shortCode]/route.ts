import { HttpError, jsonError } from "@/server/http/errors";
import { getProviderByShortCode } from "@/server/services/onboardingService";
import { shortCodeSchema } from "@/shared/schemas/onboarding";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ shortCode: string }> },
) {
  try {
    const { shortCode } = await params;

    if (!shortCodeSchema.safeParse(shortCode).success) {
      throw new HttpError(400, "El código del sello no es válido");
    }

    return Response.json(await getProviderByShortCode(shortCode));
  } catch (error) {
    return jsonError(error);
  }
}
