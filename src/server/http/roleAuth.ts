import "server-only";

import { errors as joseErrors, jwtVerify, SignJWT } from "jose";

import { getRequiredEnv } from "@/server/config/env";
import { findAuthUser, type AuthUser, type UserRole } from "@/server/repositories/authRepository";
import { HttpError } from "@/server/http/errors";

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;

function getJwtKey(): Uint8Array {
  const secret = getRequiredEnv("JWT_SECRET");
  const key = new TextEncoder().encode(secret);

  if (key.length < 32) {
    throw new Error("JWT_SECRET must be at least 32 bytes long");
  }

  return key;
}

export async function createAccessToken(userId: string): Promise<string> {
  const nowSeconds = Math.floor(Date.now() / 1000);

  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt(nowSeconds)
    .setExpirationTime(nowSeconds + ACCESS_TOKEN_TTL_SECONDS)
    .sign(getJwtKey());
}

export async function requireAuthenticatedUser(request: Request): Promise<AuthUser> {
  const authorization = request.headers.get("authorization");
  const tokenMatch = authorization?.match(/^Bearer ([^\s]+)$/i);
  if (!tokenMatch) {
    throw new HttpError(401, "Se requiere un token Bearer");
  }

  let subject: string;
  try {
    const { payload } = await jwtVerify(tokenMatch[1], getJwtKey(), {
      algorithms: ["HS256"],
    });
    if (typeof payload.sub !== "string") {
      throw new HttpError(401, "Token inválido");
    }
    subject = payload.sub;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (error instanceof joseErrors.JOSEError) {
      throw new HttpError(401, "Token inválido o expirado");
    }
    throw error;
  }

  const user = await findAuthUser(subject);
  if (!user) {
    throw new HttpError(401, "La cuenta no existe o está inactiva");
  }

  return user;
}

export async function requireRoles(
  request: Request,
  allowedRoles: readonly UserRole[],
): Promise<AuthUser> {
  const user = await requireAuthenticatedUser(request);
  if (!user.roles.some((role) => allowedRoles.includes(role))) {
    throw new HttpError(403, "No tienes permisos para este recurso");
  }
  return user;
}
