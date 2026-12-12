import { jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { parseQuery } from "@/server/http/parseQuery";
import { requireRoles } from "@/server/http/roleAuth";
import { getHostProviders } from "@/server/services/hostService";
import { createProviderForHost } from "@/server/services/onboardingService";
import { hostProviderQuerySchema } from "@/shared/schemas/hosts";
import { assistedProviderSchema } from "@/shared/schemas/onboarding";

export async function GET(request: Request) {
  try {
    const user = await requireRoles(request, ["HOST"]);
    const query = parseQuery(request, hostProviderQuerySchema);

    return Response.json(await getHostProviders(user.id, query));
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireRoles(request, ["HOST"]);
    const input = await parseBody(request, assistedProviderSchema);

    return Response.json(await createProviderForHost(user.id, input), {
      status: 201,
    });
  } catch (error) {
    return jsonError(error);
  }
}
