import { issueCollabToken } from "@/server/boards";
import { readCollabSecret } from "@/server/collab-token";
import { getDb } from "@/server/db/client";
import { handle, parseToken } from "@/server/http";

/**
 * Exchanges a share-link token for a short-lived collab token. This is the single place to adapt
 * when swapping in a hosted Yjs provider: return that provider's auth token here instead.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  return handle(async () => {
    const grant = await issueCollabToken(getDb(), parseToken((await params).token), readCollabSecret());
    return Response.json({
      provider: "y-websocket",
      url: process.env.COLLAB_PUBLIC_URL ?? "ws://localhost:1234",
      room: grant.boardId,
      token: grant.token,
      expiresAt: grant.expiresAt,
      role: grant.role,
    });
  });
}
