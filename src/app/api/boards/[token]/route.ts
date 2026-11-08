import { deleteBoard, requireLink } from "@/server/boards";
import { getDb } from "@/server/db/client";
import { handle, parseToken } from "@/server/http";

type Context = { params: Promise<{ token: string }> };

export async function GET(_request: Request, { params }: Context) {
  return handle(async () => {
    const token = parseToken((await params).token);
    const { board, link } = await requireLink(getDb(), token);
    return Response.json({ id: board.id, title: board.title, role: link.role });
  });
}

export async function DELETE(_request: Request, { params }: Context) {
  return handle(async () => {
    await deleteBoard(getDb(), parseToken((await params).token));
    return new Response(null, { status: 204 });
  });
}
