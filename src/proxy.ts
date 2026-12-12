import { NextResponse, type NextRequest } from "next/server";

/**
 * Orígenes permitidos. Acepta valores exactos y comodines:
 *   - http://localhost:3000
 *   - https://mi-frontend.vercel.app
 *   - https://*.vercel.app
 *   - *
 *
 * Por defecto se permite localhost y cualquier preview de Vercel.
 */
const defaultOrigins = [
  "http://localhost:3000",
  "http://localhost:3001",
  "https://*.vercel.app",
];

function getAllowedOrigins(): string[] {
  const raw = process.env.CORS_ORIGINS?.trim();
  if (!raw) return defaultOrigins;

  return raw
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function escapeRegex(value: string): string {
  return value.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
}

function originMatchesPattern(origin: string, pattern: string): boolean {
  if (pattern === "*") return true;

  const normalized = pattern.includes("://") ? pattern : `https://${pattern}`;
  const regex = new RegExp(`^${escapeRegex(normalized).replace(/\*/g, ".*")}$`, "i");

  return regex.test(origin);
}

function resolveOrigin(origin: string | null): string | null {
  if (!origin) return null;

  const allowed = getAllowedOrigins();
  if (allowed.includes("*")) return "*";

  return allowed.some((pattern) => originMatchesPattern(origin, pattern))
    ? origin
    : null;
}

export function proxy(request: NextRequest) {
  const origin = request.headers.get("origin");
  const allowedOrigin = resolveOrigin(origin);

  if (request.method === "OPTIONS") {
    const headers = new Headers();
    headers.set("Vary", "Origin");

    if (allowedOrigin) {
      headers.set("Access-Control-Allow-Origin", allowedOrigin);
      headers.set(
        "Access-Control-Allow-Methods",
        "GET,POST,PATCH,PUT,DELETE,OPTIONS",
      );
      headers.set(
        "Access-Control-Allow-Headers",
        "Content-Type, Authorization, Idempotency-Key",
      );
      headers.set("Access-Control-Max-Age", "86400");
    }

    return new NextResponse(null, { status: 204, headers });
  }

  const response = NextResponse.next();
  response.headers.set("Vary", "Origin");

  if (allowedOrigin) {
    response.headers.set("Access-Control-Allow-Origin", allowedOrigin);
    response.headers.set("Access-Control-Allow-Credentials", "false");
  }

  return response;
}

export const config = {
  matcher: "/api/:path*",
};
