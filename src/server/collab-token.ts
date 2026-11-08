import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

/**
 * Short-lived, signed grant that lets a browser join one board's collab room with one role.
 * The Next.js app signs it after checking the share link; the collab server verifies it with the
 * same COLLAB_SECRET, so the two never need to share sessions.
 */
const claimsSchema = z.object({
  v: z.literal(1),
  boardId: z.uuid(),
  linkId: z.uuid(),
  role: z.enum(["owner", "edit", "view"]),
  /** Expiry as unix seconds. */
  exp: z.number().int(),
});

export type CollabClaims = z.infer<typeof claimsSchema>;

export const COLLAB_TOKEN_TTL_SECONDS = 60 * 60;
const MIN_SECRET_LENGTH = 32;

export function readCollabSecret(env: NodeJS.ProcessEnv = process.env): string {
  const secret = env.COLLAB_SECRET;
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    throw new Error(`COLLAB_SECRET must be set to at least ${MIN_SECRET_LENGTH} characters.`);
  }
  return secret;
}

function sign(data: string, secret: string): string {
  return createHmac("sha256", secret).update(data).digest("base64url");
}

export function signCollabToken(
  claims: Omit<CollabClaims, "v" | "exp">,
  secret: string,
  now: number = Date.now(),
  ttlSeconds: number = COLLAB_TOKEN_TTL_SECONDS,
): { token: string; expiresAt: number } {
  const exp = Math.floor(now / 1000) + ttlSeconds;
  const payload = Buffer.from(JSON.stringify({ v: 1, ...claims, exp })).toString("base64url");
  return { token: `${payload}.${sign(payload, secret)}`, expiresAt: exp * 1000 };
}

export type VerifyResult =
  | { ok: true; claims: CollabClaims }
  | { ok: false; reason: "malformed" | "bad-signature" | "expired" };

export function verifyCollabToken(token: string, secret: string, now: number = Date.now()): VerifyResult {
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return { ok: false, reason: "malformed" };

  const expected = Buffer.from(sign(payload, secret));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return { ok: false, reason: "bad-signature" };
  }

  let claims: CollabClaims;
  try {
    const parsed = claimsSchema.safeParse(JSON.parse(Buffer.from(payload, "base64url").toString("utf8")));
    if (!parsed.success) return { ok: false, reason: "malformed" };
    claims = parsed.data;
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (claims.exp * 1000 <= now) return { ok: false, reason: "expired" };
  return { ok: true, claims };
}
