import "server-only";

import type { z } from "zod";

import { HttpError } from "@/server/http/errors";

async function readJson(request: Request, allowEmpty: boolean): Promise<unknown> {
  let text: string;

  try {
    text = await request.text();
  } catch {
    throw new HttpError(400, "No se pudo leer el cuerpo de la petición");
  }

  if (!text.trim()) {
    if (allowEmpty) return {};
    throw new HttpError(400, "El cuerpo debe contener JSON válido");
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "El cuerpo debe contener JSON válido");
  }
}

function validate<Schema extends z.ZodType>(schema: Schema, value: unknown): z.output<Schema> {
  const result = schema.safeParse(value);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join(".") || "body"}: ${issue.message}`)
      .join("; ");
    throw new HttpError(400, `Datos inválidos: ${details}`);
  }

  return result.data;
}

export async function parseBody<Schema extends z.ZodType>(
  request: Request,
  schema: Schema,
): Promise<z.output<Schema>> {
  return validate(schema, await readJson(request, false));
}

export async function parseOptionalBody<Schema extends z.ZodType>(
  request: Request,
  schema: Schema,
): Promise<z.output<Schema>> {
  return validate(schema, await readJson(request, true));
}
