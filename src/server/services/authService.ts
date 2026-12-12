import "server-only";

import { compare, hash } from "bcryptjs";

import { getDbPool, postgresErrorCode, withTransaction } from "@/server/db";
import type { ClientInfo } from "@/server/http/clientInfo";
import { HttpError } from "@/server/http/errors";
import { ACCESS_TOKEN_TTL_SECONDS, createAccessToken } from "@/server/http/roleAuth";
import {
  activeNeighborhoodExists,
  activeNeighborhoodIds,
  categoryExists,
  createUser,
  findAuthUser,
  findLoginRecord,
  findPasswordRecord,
  hostServesNeighborhood,
  updateUserProfile,
  type AuthUser,
} from "@/server/repositories/authRepository";
import {
  createSession,
  listUserSessions,
  recordSecurityEvent,
  REFRESH_TOKEN_TTL_SECONDS,
  revokeAllUserSessions,
  revokeSessionById,
  revokeSessionByRefreshToken,
  rotateSession,
  type SessionListItem,
} from "@/server/repositories/sessionRepository";
import type {
  ChangePasswordInput,
  LoginInput,
  RefreshTokenInput,
  RegistrationInput,
  UpdateProfileInput,
} from "@/shared/schemas/auth";

export interface AuthResponse {
  tokenType: "Bearer";
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
  refreshExpiresIn: number;
  user: AuthUser;
}

export function buildAuthResponse(
  user: AuthUser,
  accessToken: string,
  refreshToken: string,
): AuthResponse {
  return {
    tokenType: "Bearer",
    accessToken,
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    refreshToken,
    refreshExpiresIn: REFRESH_TOKEN_TTL_SECONDS,
    user,
  };
}

export async function register(
  input: RegistrationInput,
  clientInfo: ClientInfo,
): Promise<AuthResponse> {
  const passwordHash = await hash(input.password, 12);

  try {
    return await withTransaction(async (client) => {
      if (input.role === "HOST") {
        const neighborhoods = await activeNeighborhoodIds(client, input.neighborhoodIds);
        if (neighborhoods.length !== input.neighborhoodIds.length) {
          throw new HttpError(400, "Uno o más barrios no existen o están inactivos");
        }
      }

      if (input.role === "PROVIDER") {
        const neighborhoodIsActive = await activeNeighborhoodExists(
          client,
          input.neighborhoodId,
        );
        if (!neighborhoodIsActive) {
          throw new HttpError(400, "El barrio no existe o está inactivo");
        }

        const hostIsAvailable = await hostServesNeighborhood(
          client,
          input.hostId,
          input.neighborhoodId,
        );
        if (!hostIsAvailable) {
          throw new HttpError(400, "El anfitrión no está asociado a ese barrio");
        }

        if (input.categoryId && !(await categoryExists(client, input.categoryId))) {
          throw new HttpError(400, "La categoría no existe");
        }
      }

      const user = await createUser(client, input, passwordHash, clientInfo.userAgent);
      const session = await createSession(client, user.id, clientInfo);

      await recordSecurityEvent(client, {
        userId: user.id,
        eventType: "REGISTERED",
        clientInfo,
      });

      return buildAuthResponse(
        user,
        await createAccessToken(user.id, session.id),
        session.refreshToken,
      );
    });
  } catch (error) {
    const code = postgresErrorCode(error);
    if (code === "23505") {
      throw new HttpError(409, "Ya existe una cuenta con ese email o teléfono");
    }
    if (code === "23503" || code === "23514") {
      throw new HttpError(400, "Uno de los datos relacionados no es válido");
    }
    throw error;
  }
}

export async function login(
  input: LoginInput,
  clientInfo: ClientInfo,
): Promise<AuthResponse> {
  const user = await findLoginRecord(input.email);

  let passwordMatches = false;
  if (user?.passwordHash) {
    passwordMatches = await compare(input.password, user.passwordHash);
  } else {
    await hash(input.password, 12);
  }

  if (!user || !user.isActive || !user.passwordHash || !passwordMatches || user.roles.length === 0) {
    await recordSecurityEvent(getDbPool(), {
      userId: user?.id ?? null,
      email: input.email,
      eventType: "LOGIN_FAILED",
      clientInfo,
    });
    throw new HttpError(401, "Credenciales inválidas");
  }

  return withTransaction(async (client) => {
    const session = await createSession(client, user.id, clientInfo);

    await recordSecurityEvent(client, {
      userId: user.id,
      eventType: "LOGIN_SUCCESS",
      clientInfo,
    });

    return buildAuthResponse(
      {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        roles: user.roles,
      },
      await createAccessToken(user.id, session.id),
      session.refreshToken,
    );
  });
}

export async function refresh(
  input: RefreshTokenInput,
  clientInfo: ClientInfo,
): Promise<AuthResponse> {
  const result = await withTransaction((client) =>
    rotateSession(client, { refreshToken: input.refreshToken, clientInfo }),
  );

  if (result.status === "ok") {
    const user = await findAuthUser(result.userId);
    if (!user) {
      throw new HttpError(401, "La cuenta no existe o está inactiva");
    }

    await recordSecurityEvent(getDbPool(), {
      userId: user.id,
      eventType: "TOKEN_REFRESHED",
      clientInfo,
    });

    return buildAuthResponse(
      user,
      await createAccessToken(user.id, result.session.id),
      result.session.refreshToken,
    );
  }

  if (result.status === "reuse") {
    await withTransaction(async (client) => {
      await revokeAllUserSessions(client, result.userId);
      await recordSecurityEvent(client, {
        userId: result.userId,
        eventType: "REFRESH_TOKEN_REUSE",
        clientInfo,
      });
    });

    throw new HttpError(401, "Sesión inválida. Inicia sesión de nuevo");
  }

  if (result.status === "expired") {
    await recordSecurityEvent(getDbPool(), {
      userId: result.userId,
      eventType: "REFRESH_TOKEN_EXPIRED",
      clientInfo,
    });
  } else {
    await recordSecurityEvent(getDbPool(), {
      eventType: "REFRESH_TOKEN_INVALID",
      clientInfo,
    });
  }

  throw new HttpError(401, "Sesión inválida o expirada");
}

export async function logout(
  input: RefreshTokenInput,
  clientInfo: ClientInfo,
): Promise<void> {
  const revoked = await revokeSessionByRefreshToken(getDbPool(), input.refreshToken);

  if (revoked) {
    await recordSecurityEvent(getDbPool(), {
      userId: revoked.userId,
      eventType: "LOGOUT",
      clientInfo,
    });
  }
}

export async function getSessions(
  userId: string,
  currentSessionId: string,
): Promise<SessionListItem[]> {
  return listUserSessions(userId, currentSessionId);
}

export async function revokeSession(
  userId: string,
  sessionId: string,
  clientInfo: ClientInfo,
): Promise<void> {
  const revoked = await revokeSessionById(getDbPool(), userId, sessionId);

  if (!revoked) {
    throw new HttpError(404, "Sesión no encontrada");
  }

  await recordSecurityEvent(getDbPool(), {
    userId,
    eventType: "SESSION_REVOKED",
    clientInfo,
    metadata: { sessionId },
  });
}

export async function changePassword(
  userId: string,
  currentSessionId: string,
  input: ChangePasswordInput,
  clientInfo: ClientInfo,
): Promise<void> {
  const record = await findPasswordRecord(userId);
  if (!record?.passwordHash) {
    throw new HttpError(401, "La cuenta no existe o está inactiva");
  }

  const currentMatches = await compare(input.currentPassword, record.passwordHash);
  if (!currentMatches) {
    await recordSecurityEvent(getDbPool(), {
      userId,
      eventType: "PASSWORD_CHANGE_FAILED",
      clientInfo,
    });
    throw new HttpError(400, "La contraseña actual no es correcta");
  }

  const newPasswordHash = await hash(input.newPassword, 12);

  await withTransaction(async (client) => {
    await client.query(
      "UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1",
      [userId, newPasswordHash],
    );

    await revokeAllUserSessions(client, userId, currentSessionId);

    await recordSecurityEvent(client, {
      userId,
      eventType: "PASSWORD_CHANGED",
      clientInfo,
    });
  });
}

export async function updateProfile(
  userId: string,
  input: UpdateProfileInput,
): Promise<AuthUser> {
  try {
    await withTransaction((client) => updateUserProfile(client, userId, input));
  } catch (error) {
    if (postgresErrorCode(error) === "23505") {
      throw new HttpError(409, "Ese teléfono ya está registrado");
    }
    throw error;
  }

  const user = await findAuthUser(userId);
  if (!user) {
    throw new HttpError(401, "La cuenta no existe o está inactiva");
  }

  return user;
}
