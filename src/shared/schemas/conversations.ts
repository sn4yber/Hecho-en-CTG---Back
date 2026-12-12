import { z } from "zod";

export const startConversationSchema = z.object({
  providerId: z.uuid(),
});

export const sendMessageSchema = z.object({
  content: z.string().trim().min(1).max(2000),
});

export const conversationListQuerySchema = z.object({
  status: z.enum(["OPEN", "CLOSED"]).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export const messageListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export type StartConversationInput = z.infer<typeof startConversationSchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;
export type ConversationListQueryInput = z.infer<
  typeof conversationListQuerySchema
>;
export type MessageListQueryInput = z.infer<typeof messageListQuerySchema>;
