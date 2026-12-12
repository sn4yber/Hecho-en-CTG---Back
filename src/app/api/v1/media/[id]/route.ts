import { z } from "zod";

import { HttpError, jsonError } from "@/server/http/errors";
import { getOptionalUser, requireAuthenticatedUser } from "@/server/http/roleAuth";
import {
  deleteMedia,
  getPublicMedia,
} from "@/server/services/mediaService";

export const runtime = "nodejs";

const mediaIdSchema = z.uuid();

async function readMediaId(params: Promise<{ id: string }>): Promise<string> {
  const { id } = await params;
  if (!mediaIdSchema.safeParse(id).success) {
    throw new HttpError(400, "El id del archivo debe ser un UUID válido");
  }
  return id;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const mediaId = await readMediaId(params);
    const user = await getOptionalUser(request);
    const { media, buffer } = await getPublicMedia(mediaId, user);

    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": media.mimeType,
        "Content-Length": String(buffer.byteLength),
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireAuthenticatedUser(request);
    const mediaId = await readMediaId(params);

    return Response.json(await deleteMedia(user, mediaId));
  } catch (error) {
    return jsonError(error);
  }
}
