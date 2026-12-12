import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { parseBody } from "@/server/http/parseBody";
import { parseQuery } from "@/server/http/parseQuery";
import { requireRoles } from "@/server/http/roleAuth";
import {
  getMyConversationMessages,
  sendMyMessage,
} from "@/server/services/conversationService";
import {
  messageListQuerySchema,
  sendMessageSchema,
} from "@/shared/schemas/conversations";

const conversationIdSchema = z.uuid();

async function readConversationId(
  params: Promise<{ id: string }>,
): Promise<string> {
  const { id } = await params;
  if (!conversationIdSchema.safeParse(id).success) {
    throw new HttpError(400, "El id de la conversación debe ser un UUID válido");
  }
  return id;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireRoles(request, ["TOURIST", "PROVIDER"]);
    const conversationId = await readConversationId(params);
    const query = parseQuery(request, messageListQuerySchema);

    return Response.json(
      await getMyConversationMessages(user, conversationId, query),
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireRoles(request, ["TOURIST", "PROVIDER"]);
    const conversationId = await readConversationId(params);
    const input = await parseBody(request, sendMessageSchema);

    return Response.json(
      await sendMyMessage(user, conversationId, input),
      { status: 201 },
    );
  } catch (error) {
    return jsonError(error);
  }
}
