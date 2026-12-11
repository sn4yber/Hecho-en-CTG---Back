import "server-only";

import { compare, hash } from "bcryptjs";

import { HttpError } from "@/server/http/errors";
import { ACCESS_TOKEN_TTL_SECONDS, createAccessToken } from "@/server/http/roleAuth";
import {
  activeNeighborhoodExists,
  activeNeighborhoodIds,
  categoryExists,
  createUser,
  findLoginRecord,
  hostServesNeighborhood,
  type AuthUser,
} from "@/server/repositories/authRepository";
import { withTransaction } from "@/server/db";
import type { LoginInput, RegistrationInput } from "@/shared/schemas/auth";

interface AuthResponse {
  tokenType: "Bearer";
  accessToken: string;
  expiresIn: number;
  user: AuthUser;
}

function postgresErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return undefined;
  }

  return typeof error.code === "string" ? error.code : undefined;
}

export async function register(
  input: RegistrationInput,
  userAgent: string | null,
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

      const user = await createUser(client, input, passwordHash, userAgent);
      const accessToken = await createAccessToken(user.id);

      return {
        tokenType: "Bearer",
        accessToken,
        expiresIn: ACCESS_TOKEN_TTL_SECONDS,
        user,
      };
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

export async function login(input: LoginInput): Promise<AuthResponse> {
  const user = await findLoginRecord(input.email);
  let passwordMatches = false;
  if (user?.passwordHash) {
    passwordMatches = await compare(input.password, user.passwordHash);
  } else {
    await hash(input.password, 12);
  }

  if (!user || !user.isActive || !user.passwordHash || !passwordMatches || user.roles.length === 0) {
    throw new HttpError(401, "Credenciales inválidas");
  }

  return {
    tokenType: "Bearer",
    accessToken: await createAccessToken(user.id),
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    user: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      roles: user.roles,
    },
  };
}
