import "server-only";

import { serverEnv } from "@/server/config/env";
import type { HealthResponse } from "@/shared/schemas/health";

export function getHealthStatus(): HealthResponse {
  return {
    status: "ok",
    architecture: "monolith-client-server",
    runtime: `node (${serverEnv.nodeEnv})`,
  };
}
