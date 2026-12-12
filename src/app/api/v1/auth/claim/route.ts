import { getClientInfo } from "@/server/http/clientInfo";
import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { claimProviderAccount } from "@/server/services/onboardingService";
import { claimAccountSchema } from "@/shared/schemas/onboarding";

export async function POST(request: Request) {
  try {
    const input = await parseBody(request, claimAccountSchema);
    return Response.json(
      await claimProviderAccount(input, getClientInfo(request)),
    );
  } catch (error) {
    return jsonError(error);
  }
}
