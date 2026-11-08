import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { POST as createBoardRoute } from "@/app/api/boards/route";
import { DELETE as deleteBoardRoute, GET as getBoardRoute } from "@/app/api/boards/[token]/route";
import { GET as listLinksRoute, POST as createLinkRoute } from "@/app/api/boards/[token]/links/route";
import { DELETE as revokeLinkRoute } from "@/app/api/boards/[token]/links/[linkId]/route";
import { POST as collabRoute } from "@/app/api/boards/[token]/collab/route";
import { resolveLink, type PublicLink } from "@/server/boards";
import { verifyCollabToken } from "@/server/collab-token";
import { getDb } from "@/server/db/client";
import { resetDb } from "./test-db";

const db = getDb();
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });
const json = (body: unknown) =>
  new Request("http://test.local", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
const empty = () => new Request("http://test.local");

/** Creates a board and returns its owner, edit and view tokens. */
async function setupBoard() {
  const created = await createBoardRoute(json({ title: "Launch plan" }));
  expect(created.status).toBe(201);
  const { ownerToken } = await created.json();
  const { links } = (await (await listLinksRoute(empty(), ctx({ token: ownerToken }))).json()) as { links: PublicLink[] };
  const edit = links.find((l) => l.role === "edit")!;
  const view = links.find((l) => l.role === "view")!;
  return { owner: ownerToken as string, edit, view };
}

beforeEach(() => resetDb(db));
afterAll(() => db.$client.end());

describe("share link permissions", () => {
  it("creates a board with owner, edit and view links", async () => {
    const { owner, edit, view } = await setupBoard();
    for (const [token, role] of [[owner, "owner"], [edit.token, "edit"], [view.token, "view"]]) {
      const res = await getBoardRoute(empty(), ctx({ token }));
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ title: "Launch plan", role });
    }
  });

  it("only lets the owner list, create and revoke links", async () => {
    const { edit, view } = await setupBoard();
    for (const token of [edit.token, view.token]) {
      expect((await listLinksRoute(empty(), ctx({ token }))).status).toBe(403);
      expect((await createLinkRoute(json({ role: "edit" }), ctx({ token }))).status).toBe(403);
      expect((await revokeLinkRoute(empty(), ctx({ token, linkId: view.id }))).status).toBe(403);
    }
  });

  it("only lets the owner delete the board", async () => {
    const { owner, edit, view } = await setupBoard();
    expect((await deleteBoardRoute(empty(), ctx({ token: edit.token }))).status).toBe(403);
    expect((await deleteBoardRoute(empty(), ctx({ token: view.token }))).status).toBe(403);
    expect((await deleteBoardRoute(empty(), ctx({ token: owner }))).status).toBe(204);
    expect((await getBoardRoute(empty(), ctx({ token: edit.token }))).status).toBe(404);
  });

  it("stops accepting a link immediately after it is revoked", async () => {
    const { owner, view } = await setupBoard();
    expect((await revokeLinkRoute(empty(), ctx({ token: owner, linkId: view.id }))).status).toBe(204);
    expect(await resolveLink(db, view.token)).toBeNull();
    expect((await getBoardRoute(empty(), ctx({ token: view.token }))).status).toBe(404);
    expect((await collabRoute(empty(), ctx({ token: view.token }))).status).toBe(404);
  });

  it("refuses to revoke the owner link or links of another board", async () => {
    const first = await setupBoard();
    const second = await setupBoard();
    const { links } = await (await listLinksRoute(empty(), ctx({ token: first.owner }))).json();
    const ownerLink = links.find((l: PublicLink) => l.role === "owner");
    expect((await revokeLinkRoute(empty(), ctx({ token: first.owner, linkId: ownerLink.id }))).status).toBe(400);
    expect((await revokeLinkRoute(empty(), ctx({ token: first.owner, linkId: second.view.id }))).status).toBe(404);
    expect(await resolveLink(db, second.view.token)).not.toBeNull();
  });

  it("issues collab tokens that carry the link's role and nothing more", async () => {
    const { owner, edit, view } = await setupBoard();
    const secret = process.env.COLLAB_SECRET!;
    for (const [token, role] of [[owner, "owner"], [edit.token, "edit"], [view.token, "view"]] as const) {
      const body = await (await collabRoute(empty(), ctx({ token }))).json();
      expect(body.role).toBe(role);
      const verified = verifyCollabToken(body.token, secret);
      expect(verified).toMatchObject({ ok: true, claims: { role, boardId: body.room } });
    }
  });

  it("creates new links with the requested role and validates input", async () => {
    const { owner } = await setupBoard();
    const res = await createLinkRoute(json({ role: "view" }), ctx({ token: owner }));
    expect(res.status).toBe(201);
    const { link } = await res.json();
    expect((await getBoardRoute(empty(), ctx({ token: link.token }))).status).toBe(200);

    expect((await createLinkRoute(json({ role: "owner" }), ctx({ token: owner }))).status).toBe(400);
    expect((await createLinkRoute(new Request("http://x", { method: "POST", body: "{nope" }), ctx({ token: owner }))).status).toBe(400);
  });

  it("returns 404 for unknown and malformed tokens without hitting the database", async () => {
    expect((await getBoardRoute(empty(), ctx({ token: "doesnotexist_but_valid_shape" }))).status).toBe(404);
    expect((await getBoardRoute(empty(), ctx({ token: "../../etc/passwd" }))).status).toBe(404);
    expect((await getBoardRoute(empty(), ctx({ token: "x" }))).status).toBe(404);
  });

  it("rejects over-long titles", async () => {
    expect((await createBoardRoute(json({ title: "x".repeat(500) }))).status).toBe(400);
  });
});
