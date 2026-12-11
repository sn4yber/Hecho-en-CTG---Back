import "server-only";

import type { z } from "zod";

import { HttpError } from "@/server/http/errors";

export async function parseBody<Schema extends z.ZodType>(
  request: Request,
  schema: Schema,
): Promise<z.output<Schema>> {
  let value: unknown;

  try {
    value = await request.json();
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new HttpError(400, "El cuerpo debe contener JSON válido");
    }
    throw error;
  }

  const result = schema.safeParse(value);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join(".") || "body"}: ${issue.message}`)
      .join("; ");
    throw new HttpError(400, `Datos inválidos: ${details}`);
  }

  return result.data;
}
