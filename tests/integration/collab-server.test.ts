import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import { WebsocketProvider } from "y-websocket";
import * as Y from "yjs";
import { addShapes, readShapes, setTitle } from "@/lib/board/doc";
import { createBoard, listLinks, loadBoardDoc, resolveLink, revokeLink } from "@/server/boards";
import { signCollabToken } from "@/server/collab-token";
import { getDb } from "@/server/db/client";
import { postgresPersistence } from "../../server/collab/persistence";
import { CLOSE_FORBIDDEN, CLOSE_INVALID_TOKEN, createCollabServer, type CollabServer } from "../../server/collab/server";
import { rect } from "../unit/helpers";
import { resetDb } from "./test-db";

const SECRET = "collab-integration-secret-0123456789abcdef";
const db = getDb();
let collab: CollabServer;
const providers: WebsocketProvider[] = [];

async function waitFor(condition: () => boolean, timeoutMs = 4_000): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > timeoutMs) throw new Error("Timed out waiting for condition");
    await new Promise((r) => setTimeout(r, 20));
  }
}

/** Connects a real y-websocket client using the board's share-link token, like the browser does. */
async function join(shareToken: string, tokenOverride?: string) {
  const resolved = (await resolveLink(db, shareToken))!;
  const token =
    tokenOverride ??
    signCollabToken({ boardId: resolved.board.id, linkId: resolved.link.id, role: resolved.link.role }, SECRET).token;
  const doc = new Y.Doc();
  const provider = new WebsocketProvider(`ws://127.0.0.1:${collab.port}`, resolved.board.id, doc, {
    params: { token },
    WebSocketPolyfill: WebSocket as unknown as typeof globalThis.WebSocket,
    disableBc: true,
  });
  const closes: number[] = [];
  provider.on("connection-close", (event) => event && closes.push(event.code));
  providers.push(provider);
  return { doc, provider, closes };
}

async function boardWithLinks() {
  const { ownerToken } = await createBoard(db, { title: "Collab test" });
  const links = await listLinks(db, ownerToken);
  return {
    owner: ownerToken,
    edit: links.find((l) => l.role === "edit")!,
    view: links.find((l) => l.role === "view")!,
  };
}

beforeAll(async () => {
  collab = await createCollabServer({
    secret: SECRET,
    persistence: postgresPersistence(db),
    host: "127.0.0.1",
    revalidateIntervalMs: 150,
    log: () => {},
  });
});
beforeEach(() => resetDb(db));
afterEach(() => {
  providers.splice(0).forEach((p) => p.destroy());
});
afterAll(async () => {
  await collab.close();
  await db.$client.end();
});

describe("collab server", () => {
  it("merges concurrent edits from two editors and persists the result to Postgres", async () => {
    const { owner, edit } = await boardWithLinks();
    const alice = await join(owner);
    const bob = await join(edit.token);
    await waitFor(() => alice.provider.synced && bob.provider.synced);

    addShapes(alice.doc, [rect("from-alice", { x: 10 })]);
    addShapes(bob.doc, [rect("from-bob", { x: 400 })]);
    setTitle(bob.doc, "Renamed live");
    await waitFor(() => readShapes(alice.doc).length === 2 && readShapes(bob.doc).length === 2);
    expect(readShapes(alice.doc)).toEqual(readShapes(bob.doc));

    alice.provider.destroy();
    bob.provider.destroy();
    await waitFor(() => collab.roomCount() === 0);

    const resolved = (await resolveLink(db, owner))!;
    const stored = new Y.Doc();
    Y.applyUpdate(stored, (await loadBoardDoc(db, resolved.board.id))!);
    expect(readShapes(stored).map((s) => s.id).sort()).toEqual(["from-alice", "from-bob"]);
    expect(resolved.board.title).toBe("Renamed live");
  });

  it("serves the board to viewers but never accepts their writes", async () => {
    const { owner, view } = await boardWithLinks();
    const editor = await join(owner);
    await waitFor(() => editor.provider.synced);
    addShapes(editor.doc, [rect("existing")]);

    const viewer = await join(view.token);
    await waitFor(() => viewer.provider.synced && readShapes(viewer.doc).length === 1);

    // A modified client could write to its local doc; the server must drop it.
    addShapes(viewer.doc, [rect("forged-by-viewer")]);
    addShapes(editor.doc, [rect("after")]);
    await waitFor(() => readShapes(viewer.doc).some((s) => s.id === "after"));
    await new Promise((r) => setTimeout(r, 200));
    expect(readShapes(editor.doc).map((s) => s.id).sort()).toEqual(["after", "existing"]);

    // A fresh client sees only what the server accepted.
    const late = await join(owner);
    await waitFor(() => late.provider.synced && readShapes(late.doc).length === 2);
    expect(readShapes(late.doc).map((s) => s.id)).not.toContain("forged-by-viewer");
  });

  it("disconnects a live session when its share link is revoked", async () => {
    const { owner, edit } = await boardWithLinks();
    const guest = await join(edit.token);
    await waitFor(() => guest.provider.synced);

    await revokeLink(db, owner, edit.id);
    await waitFor(() => guest.closes.includes(CLOSE_FORBIDDEN));
    expect(guest.provider.shouldConnect).toBe(false);
  });

  it("rejects missing, forged and cross-board tokens", async () => {
    const first = await boardWithLinks();
    const second = await boardWithLinks();

    const forged = await join(first.owner, "not-a-real-token");
    await waitFor(() => forged.closes.includes(CLOSE_INVALID_TOKEN));

    const other = (await resolveLink(db, second.owner))!;
    const crossToken = signCollabToken({ boardId: other.board.id, linkId: other.link.id, role: "owner" }, SECRET).token;
    const cross = await join(first.owner, crossToken);
    await waitFor(() => cross.closes.includes(CLOSE_FORBIDDEN));
    expect(readShapes(cross.doc)).toEqual([]);
  });

  it("shares presence between collaborators and cleans it up on disconnect", async () => {
    const { owner, view } = await boardWithLinks();
    const alice = await join(owner);
    const viewer = await join(view.token);
    await waitFor(() => alice.provider.synced && viewer.provider.synced);

    viewer.provider.awareness.setLocalStateField("user", { name: "Viewer Vic", color: "#5B7F62" });
    await waitFor(() =>
      [...alice.provider.awareness.getStates().values()].some((s) => s.user?.name === "Viewer Vic"),
    );
    viewer.provider.destroy();
    await waitFor(() => alice.provider.awareness.getStates().size === 1);
  });
});
