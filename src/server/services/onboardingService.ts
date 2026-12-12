import "server-only";

import { createHash, randomBytes, randomUUID } from "node:crypto";

import { hash } from "bcryptjs";

import { postgresErrorCode, setAuditActor, withTransaction } from "@/server/db";
import type { ClientInfo } from "@/server/http/clientInfo";
import { HttpError } from "@/server/http/errors";
import { createAccessToken } from "@/server/http/roleAuth";
import {
  activeNeighborhoodExists,
  categoryExists,
  hostServesNeighborhood,
} from "@/server/repositories/authRepository";
import {
  claimAccount,
  consumeProviderInvitations,
  createAssistedProvider,
  createProviderInvitation,
  findInvitationForClaim,
} from "@/server/repositories/onboardingRepository";
import {
  getHostByUserId,
  getProviderProfileById,
  getPublicProviderByShortCode,
  replaceReferencePrice,
  type ProviderProfile,
  type PublicProviderItem,
} from "@/server/repositories/providerRepository";
import {
  createSession,
  recordSecurityEvent,
} from "@/server/repositories/sessionRepository";
import {
  buildAuthResponse,
  type AuthResponse,
} from "@/server/services/authService";
import type {
  AssistedProviderInput,
  ClaimAccountInput,
} from "@/shared/schemas/onboarding";

const invitationTtlMs = 7 * 24 * 60 * 60 * 1000;
const defaultPriceUnit = "por persona";

export interface AssistedProviderResult {
  provider: ProviderProfile;
  claim: { token: string; expiresAt: Date };
}

export interface ClaimResponse extends AuthResponse {
  providerId: string;
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createProviderForHost(
  hostUserId: string,
  input: AssistedProviderInput,
): Promise<AssistedProviderResult> {
  const host = await getHostByUserId(hostUserId);
  if (!host) {
    throw new HttpError(404, "Perfil de anfitrión no encontrado");
  }

  const userId = randomUUID();
  const token = randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + invitationTtlMs);

  try {
    const providerId = await withTransaction(async (client) => {
      await setAuditActor(client, hostUserId, "HOST");

      if (!(await activeNeighborhoodExists(client, input.neighborhoodId))) {
        throw new HttpError(400, "El barrio no existe o está inactivo");
      }

      if (!(await hostServesNeighborhood(client, host.id, input.neighborhoodId))) {
        throw new HttpError(403, "No administras ese barrio");
      }

      if (input.categoryId && !(await categoryExists(client, input.categoryId))) {
        throw new HttpError(400, "La categoría no existe");
      }

      const createdProviderId = await createAssistedProvider(
        client,
        input,
        userId,
        host.id,
      );

      await createProviderInvitation(client, {
        providerId: createdProviderId,
        hostId: host.id,
        tokenHash: hashToken(token),
        expiresAt,
      });

      if (input.referencePrice) {
        await replaceReferencePrice(client, createdProviderId, {
          amountCop: input.referencePrice.amountCop,
          unit: input.referencePrice.unit ?? defaultPriceUnit,
          proposedByUserId: userId,
          definedByHostId: host.id,
        });
      }

      return createdProviderId;
    });

    const provider = await getProviderProfileById(providerId);
    if (!provider) {
      throw new HttpError(500, "No se pudo cargar el prestador creado");
    }

    return { provider, claim: { token, expiresAt } };
  } catch (error) {
    if (error instanceof HttpError) throw error;

    const code = postgresErrorCode(error);
    if (code === "23505") {
      throw new HttpError(409, "Ya existe una cuenta con ese teléfono");
    }
    if (code === "23503" || code === "23514") {
      throw new HttpError(400, "Uno de los datos relacionados no es válido");
    }
    throw error;
  }
}

export async function claimProviderAccount(
  input: ClaimAccountInput,
  clientInfo: ClientInfo,
): Promise<ClaimResponse> {
  const passwordHash = await hash(input.password, 12);

  try {
    return await withTransaction(async (client) => {
      const invitation = await findInvitationForClaim(client, hashToken(input.token));

      if (!invitation) {
        throw new HttpError(404, "Código de invitación inválido");
      }
      if (invitation.usedAt) {
        throw new HttpError(409, "Este código ya fue usado");
      }
      if (invitation.expired) {
        throw new HttpError(410, "Este código expiró");
      }
      if (invitation.email || invitation.passwordHash) {
        throw new HttpError(409, "La cuenta ya fue reclamada");
      }

      await setAuditActor(client, invitation.userId, "PROVIDER");

      const user = await claimAccount(
        client,
        invitation.userId,
        input.email,
        passwordHash,
      );

      await consumeProviderInvitations(client, invitation.providerId);

      const session = await createSession(client, user.id, clientInfo);
      await recordSecurityEvent(client, {
        userId: user.id,
        eventType: "PROVIDER_CLAIMED",
        clientInfo,
      });

      return {
        ...buildAuthResponse(
          {
            id: user.id,
            fullName: user.fullName,
            email: user.email,
            phone: user.phone,
            roles: ["PROVIDER"],
          },
          await createAccessToken(user.id, session.id),
          session.refreshToken,
        ),
        providerId: invitation.providerId,
      };
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;

    if (postgresErrorCode(error) === "23505") {
      throw new HttpError(409, "Ese email ya está registrado");
    }
    throw error;
  }
}

export async function getProviderByShortCode(
  shortCode: string,
): Promise<PublicProviderItem> {
  const provider = await getPublicProviderByShortCode(shortCode.toUpperCase());
  if (!provider) {
    throw new HttpError(404, "Sello no encontrado o inactivo");
  }

  return provider;
}
