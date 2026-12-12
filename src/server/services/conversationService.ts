import "server-only";

import { setAuditActor, withTransaction } from "@/server/db";
import { HttpError } from "@/server/http/errors";
import type { AuthUser } from "@/server/repositories/authRepository";
import {
  getConversationForProvider,
  getConversationForTourist,
  insertMessage,
  listMessages,
  listProviderConversations,
  listTouristConversations,
  lockConversation,
  startConversation,
  touchConversation,
} from "@/server/repositories/conversationRepository";
import { getProviderForBooking } from "@/server/repositories/bookingRepository";
import { getProviderProfileByUserId } from "@/server/repositories/providerRepository";
import { getTouristByUserId } from "@/server/repositories/reviewRepository";
import { awardEvent } from "@/server/services/pointService";
import type {
  ConversationListQueryInput,
  MessageListQueryInput,
  SendMessageInput,
  StartConversationInput,
} from "@/shared/schemas/conversations";

async function requireTourist(userId: string) {
  const tourist = await getTouristByUserId(userId);
  if (!tourist) {
    throw new HttpError(404, "Perfil de turista no encontrado");
  }
  return tourist;
}

async function requireProvider(userId: string) {
  const provider = await getProviderProfileByUserId(userId);
  if (!provider) {
    throw new HttpError(404, "Perfil de prestador no encontrado");
  }
  return provider;
}

export async function startMyConversation(
  userId: string,
  input: StartConversationInput,
) {
  const tourist = await requireTourist(userId);
  const provider = await getProviderForBooking(input.providerId);

  if (!provider) {
    throw new HttpError(404, "Prestador no encontrado");
  }
  if (provider.userId === userId) {
    throw new HttpError(403, "No puedes abrir una conversación contigo");
  }
  if (!provider.hasActiveSeal) {
    throw new HttpError(409, "El prestador no tiene un sello activo");
  }

  const result = await withTransaction(async (client) => {
    await setAuditActor(client, userId, "TOURIST");
    return startConversation(client, tourist.id, provider.id);
  });

  return {
    created: result.created,
    conversation: result.conversation,
    provider: {
      id: provider.id,
      businessName: provider.businessName,
    },
  };
}

export async function getMyConversations(
  userId: string,
  query: ConversationListQueryInput,
) {
  const tourist = await requireTourist(userId);
  return listTouristConversations(tourist.id, query);
}

export async function getMyProviderConversations(
  userId: string,
  query: ConversationListQueryInput,
) {
  const provider = await requireProvider(userId);
  return listProviderConversations(provider.id, query);
}

export async function getMyConversationMessages(
  user: AuthUser,
  conversationId: string,
  query: MessageListQueryInput,
) {
  const isTourist = user.roles.includes("TOURIST");
  const isProvider = user.roles.includes("PROVIDER");

  let conversation:
    | Awaited<ReturnType<typeof getConversationForTourist>>
    | Awaited<ReturnType<typeof getConversationForProvider>> = null;

  if (isTourist) {
    const tourist = await requireTourist(user.id);
    conversation = await getConversationForTourist(conversationId, tourist.id);
  }

  if (!conversation && isProvider) {
    const provider = await requireProvider(user.id);
    conversation = await getConversationForProvider(conversationId, provider.id);
  }

  if (!conversation) {
    throw new HttpError(404, "Conversación no encontrada");
  }

  const messages = await listMessages(conversationId, query.limit, query.offset);
  return { conversation, ...messages };
}

export async function sendMyMessage(
  user: AuthUser,
  conversationId: string,
  input: SendMessageInput,
) {
  const isTourist = user.roles.includes("TOURIST");
  const isProvider = user.roles.includes("PROVIDER");

  if (!isTourist && !isProvider) {
    throw new HttpError(403, "No tienes permiso para escribir en esta conversación");
  }

  const tourist = isTourist ? await requireTourist(user.id) : null;
  const provider = isProvider ? await requireProvider(user.id) : null;

  return withTransaction(async (client) => {
    const conversation = await lockConversation(client, conversationId);
    if (!conversation) {
      throw new HttpError(404, "Conversación no encontrada");
    }

    const participantRole: "TOURIST" | "PROVIDER" | null =
      tourist && conversation.touristId === tourist.id
        ? "TOURIST"
        : provider && conversation.providerId === provider.id
          ? "PROVIDER"
          : null;

    if (!participantRole) {
      throw new HttpError(404, "Conversación no encontrada");
    }

    if (conversation.status !== "OPEN") {
      throw new HttpError(409, "La conversación está cerrada");
    }

    await setAuditActor(client, user.id, participantRole);

    const message = await insertMessage(client, {
      conversationId,
      senderUserId: user.id,
      content: input.content,
    });

    const isFirstProviderResponse =
      participantRole === "PROVIDER" &&
      conversation.providerFirstResponseAt === null;

    await touchConversation(
      client,
      conversationId,
      participantRole === "PROVIDER",
    );

    if (isFirstProviderResponse) {
      await awardEvent(client, {
        eventType: "INQUIRY_ANSWERED",
        providerId: conversation.providerId,
        referenceType: "CONVERSATION",
        referenceId: conversationId,
        idempotencyKey: `inquiry:${conversationId}:first-response`,
        payload: {
          conversationId,
          touristId: conversation.touristId,
          providerId: conversation.providerId,
        },
        actorUserId: user.id,
      });
    }

    return { message, participantRole };
  });
}
