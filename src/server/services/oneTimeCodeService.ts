import "server-only";

import { randomBytes } from "node:crypto";

import { setAuditActor, withTransaction } from "@/server/db";
import { HttpError } from "@/server/http/errors";
import {
  consumeOneTimeCode,
  createOneTimeCode,
  findCodeForRedemption,
  findLatestCodeForBooking,
  type OneTimeCodeRecord,
} from "@/server/repositories/oneTimeCodeRepository";
import { getProviderProfileByUserId } from "@/server/repositories/providerRepository";

function generateCode(): string {
  return randomBytes(4).toString("hex").toUpperCase();
}

export async function createWalkInCode(userId: string) {
  const provider = await getProviderProfileByUserId(userId);
  if (!provider) {
    throw new HttpError(404, "Perfil de prestador no encontrado");
  }

  return withTransaction(async (client) => {
    await setAuditActor(client, userId, "PROVIDER");

    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        return await createOneTimeCode(client, {
          code: generateCode(),
          providerId: provider.id,
          bookingId: null,
          kind: "WALK_IN",
          createdByUserId: userId,
        });
      } catch (error) {
        const code =
          typeof error === "object" && error !== null && "code" in error
            ? error.code
            : null;
        if (code !== "23505") throw error;
      }
    }

    throw new HttpError(500, "No se pudo generar un código único");
  });
}

export async function createBookingCode(
  client: Parameters<typeof consumeOneTimeCode>[0],
  input: {
    providerId: string;
    bookingId: string;
    createdByUserId: string;
  },
): Promise<OneTimeCodeRecord> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await createOneTimeCode(client, {
        code: generateCode(),
        providerId: input.providerId,
        bookingId: input.bookingId,
        kind: "BOOKING",
        createdByUserId: input.createdByUserId,
      });
    } catch (error) {
      const code =
        typeof error === "object" && error !== null && "code" in error
          ? error.code
          : null;
      if (code !== "23505") throw error;
    }
  }

  throw new HttpError(500, "No se pudo generar un código único");
}

export async function redeemOneTimeCode(
  client: Parameters<typeof consumeOneTimeCode>[0],
  input: {
    code: string;
    providerId: string;
    touristId: string | null;
    sessionId: string | null;
  },
): Promise<OneTimeCodeRecord> {
  const found = await findCodeForRedemption(client, input.code);

  if (!found) {
    throw new HttpError(404, "Código no encontrado");
  }
  if (found.providerId !== input.providerId) {
    throw new HttpError(400, "El código no pertenece a ese prestador");
  }
  if (found.status !== "UNUSED") {
    throw new HttpError(409, "El código ya fue usado");
  }

  const consumed = await consumeOneTimeCode(client, {
    codeId: found.id,
    touristId: input.touristId,
    sessionId: input.sessionId,
  });

  if (!consumed) {
    throw new HttpError(409, "El código ya fue usado");
  }

  return consumed;
}

export async function findCodeForBooking(bookingId: string) {
  return findLatestCodeForBooking(bookingId);
}
