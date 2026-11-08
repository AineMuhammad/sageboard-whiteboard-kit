import { revokeLink } from "@/server/boards";
import { getDb } from "@/server/db/client";
import { handle, parseToken } from "@/server/http";

type Context = { params: Promise<{ token: string; linkId: string }> };

export async function DELETE(_request: Request, { params }: Context) {
  return handle(async () => {
    const { token, linkId } = await params;
    await revokeLink(getDb(), parseToken(token), linkId);
    return new Response(null, { status: 204 });
  });
}
