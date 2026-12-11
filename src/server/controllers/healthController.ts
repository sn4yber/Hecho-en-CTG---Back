import "server-only";

import { getHealthStatus } from "@/server/services/healthService";
import type { HealthResponse } from "@/shared/schemas/health";

export function healthController(): HealthResponse {
  return getHealthStatus();
}
