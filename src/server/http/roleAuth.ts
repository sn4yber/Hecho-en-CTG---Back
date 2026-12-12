import "server-only";

import { errors as joseErrors, jwtVerify, SignJWT } from "jose";

import { getRequiredEnv } from "@/server/config/env";
import {
  findActiveSession,
  type AuthUser,
  type UserRole,
} from "@/server/repositories/authRepository";
import { HttpError } from "@/server/http/errors";

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;

interface AccessClaims {
  userId: string;
  sessionId: string;
}

function getJwtKey(): Uint8Array {
  const secret = getRequiredEnv("JWT_SECRET");
  const key = new TextEncoder().encode(secret);

  if (key.length < 32) {
    throw new Error("JWT_SECRET must be at least 32 bytes long");
  }

  return key;
}

export async function createAccessToken(
  userId: string,
  sessionId: string,
): Promise<string> {
  const nowSeconds = Math.floor(Date.now() / 1000);

  return new SignJWT({ sid: sessionId })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt(nowSeconds)
    .setExpirationTime(nowSeconds + ACCESS_TOKEN_TTL_SECONDS)
    .sign(getJwtKey());
}

async function verifyAccessToken(request: Request): Promise<AccessClaims> {
  const authorization = request.headers.get("authorization");
  const tokenMatch = authorization?.match(/^Bearer ([^\s]+)$/i);
  if (!tokenMatch) {
    throw new HttpError(401, "Se requiere un token Bearer");
  }

  try {
    const { payload } = await jwtVerify(tokenMatch[1], getJwtKey(), {
      algorithms: ["HS256"],
    });

    if (typeof payload.sub !== "string" || typeof payload.sid !== "string") {
      throw new HttpError(401, "Token inválido");
    }

    return { userId: payload.sub, sessionId: payload.sid };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (error instanceof joseErrors.JOSEError) {
      throw new HttpError(401, "Token inválido o expirado");
    }
    throw error;
  }
}

export async function requireSession(
  request: Request,
): Promise<{ user: AuthUser; sessionId: string }> {
  const claims = await verifyAccessToken(request);

  const user = await findActiveSession(claims.userId, claims.sessionId);
  if (!user) {
    throw new HttpError(401, "La sesión no existe, expiró o fue revocada");
  }

  return { user, sessionId: claims.sessionId };
}

export async function requireAuthenticatedUser(request: Request): Promise<AuthUser> {
  const { user } = await requireSession(request);
  return user;
}

/**
 * Devuelve el usuario si hay un token válido; si no, null. Útil para recursos
 * que son públicos pero que también pueden tener una versión privada.
 */
export async function getOptionalUser(request: Request): Promise<AuthUser | null> {
  if (!request.headers.get("authorization")) return null;

  try {
    return await requireAuthenticatedUser(request);
  } catch {
    return null;
  }
}

export async function requireRoles(
  request: Request,
  allowedRoles: readonly UserRole[],
): Promise<AuthUser> {
  const { user } = await requireSession(request);

  if (!user.roles.some((role) => allowedRoles.includes(role))) {
    throw new HttpError(403, "No tienes permisos para este recurso");
  }

  return user;
}
