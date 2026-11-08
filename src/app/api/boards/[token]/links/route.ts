import { createLink, createLinkSchema, listLinks } from "@/server/boards";
import { getDb } from "@/server/db/client";
import { handle, parseBody, parseToken } from "@/server/http";

type Context = { params: Promise<{ token: string }> };

export async function GET(_request: Request, { params }: Context) {
  return handle(async () => {
    const links = await listLinks(getDb(), parseToken((await params).token));
    return Response.json({ links });
  });
}

export async function POST(request: Request, { params }: Context) {
  return handle(async () => {
    const token = parseToken((await params).token);
    const { role } = await parseBody(request, createLinkSchema);
    const link = await createLink(getDb(), token, role);
    return Response.json({ link }, { status: 201 });
  });
}
