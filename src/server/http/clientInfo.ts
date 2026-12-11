import "server-only";

import { isIP } from "node:net";

export interface ClientInfo {
  ipAddress: string | null;
  userAgent: string | null;
}

export function getClientInfo(request: Request): ClientInfo {
  const forwarded = request.headers.get("x-forwarded-for");
  const candidate = forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip")?.trim();

  return {
    ipAddress: candidate && isIP(candidate) ? candidate : null,
    userAgent: request.headers.get("user-agent"),
  };
}
