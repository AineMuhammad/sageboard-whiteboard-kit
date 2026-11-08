import type { z } from "zod";
import { shareTokenSchema } from "./boards";
import { HttpError } from "./permissions";

const MAX_BODY_BYTES = 16 * 1024;

/** Runs a route handler, turning thrown HttpErrors (and anything unexpected) into JSON responses. */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof HttpError) return Response.json({ error: error.message }, { status: error.status });
    console.error(error);
    return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}

export async function parseBody<T extends z.ZodType>(request: Request, schema: T): Promise<z.infer<T>> {
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) throw new HttpError(413, "Request body is too large.");
  let json: unknown;
  try {
    json = raw ? JSON.parse(raw) : {};
  } catch {
    throw new HttpError(400, "Request body must be valid JSON.");
  }
  const result = schema.safeParse(json);
  if (!result.success) throw new HttpError(400, result.error.issues[0]?.message ?? "Invalid request.");
  return result.data;
}

/** Validates the share token from the URL before it reaches the database. */
export function parseToken(token: string): string {
  if (!shareTokenSchema.safeParse(token).success) throw new HttpError(404, "This link is invalid or has been revoked.");
  return token;
}
