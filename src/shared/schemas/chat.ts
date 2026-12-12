import { z } from "zod";

/**
 * Ctgbot es el asistente virtual de Yo Soy CTG y atiende SOLO a turistas.
 *
 * Acciones que el modelo puede pedirle al backend. El modelo NUNCA ejecuta nada
 * por sí mismo: solo devuelve la acción y sus argumentos. El orquestador valida,
 * ejecuta y vuelve a llamar al modelo con el resultado. Las acciones de escritura
 * requieren confirmación explícita del turista.
 */
export const chatActionTypes = [
  "SEARCH_PROVIDERS",
  "GET_PROVIDER_REVIEWS",
  "RESOLVE_SEAL_CODE",
  "GET_CATALOGS",
  "START_CONVERSATION",
  "GET_MY_CONVERSATIONS",
  "GET_CONVERSATION_MESSAGES",
  "SEND_MESSAGE",
  "CREATE_BOOKING",
  "GET_MY_BOOKINGS",
  "UPDATE_BOOKING_STATUS",
  "CONFIRM_BOOKING",
  "CREATE_REVIEW",
  "CREATE_COMPLAINT",
  "HANDOFF",
] as const;

export const chatIntents = [
  "SMALL_TALK",
  "CLARIFY",
  "SEARCH_PROVIDERS",
  "PROVIDER_DETAIL",
  "CONVERSATION",
  "BOOKING",
  "BOOKING_STATUS",
  "REVIEW",
  "COMPLAINT",
  "PRICING",
  "FORMALIZATION",
  "HANDOFF",
  "OUT_OF_SCOPE",
] as const;

export const chatActionSchema = z.object({
  type: z.enum(chatActionTypes),
  args: z.record(z.string(), z.unknown()).default({}),
});

export const chatHandoffSchema = z.object({
  to: z.enum(["HOST", "ADMIN", "SUPPORT"]),
  reason: z.string().trim().min(3).max(500),
});

/**
 * Contrato de salida del modelo. El backend lo valida antes de ejecutar
 * cualquier acción.
 */
export const chatReplySchema = z.object({
  reply: z.string().trim().min(1).max(2000),
  intent: z.enum(chatIntents),
  actions: z.array(chatActionSchema).max(3).default([]),
  needsConfirmation: z.boolean().default(false),
  handoff: chatHandoffSchema.nullable().default(null),
});

export type ChatAction = z.infer<typeof chatActionSchema>;
export type ChatActionType = (typeof chatActionTypes)[number];
export type ChatHandoff = z.infer<typeof chatHandoffSchema>;
export type ChatReply = z.infer<typeof chatReplySchema>;
