import "server-only";

import type { z } from "zod";

import { HttpError } from "@/server/http/errors";

export function parseQuery<Schema extends z.ZodType>(
  request: Request,
  schema: Schema,
): z.output<Schema> {
  const url = new URL(request.url);
  const raw: Record<string, string> = {};

  for (const [key, value] of url.searchParams) {
    if (!(key in raw)) {
      raw[key] = value;
    }
  }

  const result = schema.safeParse(raw);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join(".") || "query"}: ${issue.message}`)
      .join("; ");
    throw new HttpError(400, `Parámetros inválidos: ${details}`);
  }

  return result.data;
}
