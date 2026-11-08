import * as encoding from "lib0/encoding";
import { describe, expect, it } from "vitest";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";
import { addShapes, readShapes } from "@/lib/board/doc";
import { signCollabToken, verifyCollabToken } from "@/server/collab-token";
import { can, type BoardAction } from "@/server/permissions";
import { handleMessage, MESSAGE_SYNC } from "../../server/collab/protocol";
import { rect } from "./helpers";

const SECRET = "test-secret-that-is-at-least-32-characters";
const BOARD = "00000000-0000-4000-8000-0000000000aa";
const LINK = "00000000-0000-4000-8000-0000000000bb";

describe("role capabilities", () => {
  const matrix: Record<BoardAction, [owner: boolean, edit: boolean, view: boolean]> = {
    "board:view": [true, true, true],
    "board:edit": [true, true, false],
    "board:delete": [true, false, false],
    "links:list": [true, false, false],
    "links:create": [true, false, false],
    "links:revoke": [true, false, false],
  };
  for (const [action, [owner, edit, view]] of Object.entries(matrix) as [BoardAction, boolean[]][]) {
    it(`${action}: owner=${owner} edit=${edit} view=${view}`, () => {
      expect(can("owner", action)).toBe(owner);
      expect(can("edit", action)).toBe(edit);
      expect(can("view", action)).toBe(view);
    });
  }
});

describe("collab tokens", () => {
  const now = Date.UTC(2026, 0, 1);

  it("round-trips signed claims", () => {
    const { token, expiresAt } = signCollabToken({ boardId: BOARD, linkId: LINK, role: "view" }, SECRET, now, 60);
    expect(expiresAt).toBe(now + 60_000);
    const result = verifyCollabToken(token, SECRET, now);
    expect(result).toMatchObject({ ok: true, claims: { boardId: BOARD, linkId: LINK, role: "view" } });
  });

  it("rejects a token whose role was tampered with", () => {
    const { token } = signCollabToken({ boardId: BOARD, linkId: LINK, role: "view" }, SECRET, now);
    const [payload, signature] = token.split(".");
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
    const forged = Buffer.from(JSON.stringify({ ...claims, role: "owner" })).toString("base64url");
    expect(verifyCollabToken(`${forged}.${signature}`, SECRET, now)).toEqual({ ok: false, reason: "bad-signature" });
  });

  it("rejects tokens signed with another secret, expired tokens and garbage", () => {
    const { token } = signCollabToken({ boardId: BOARD, linkId: LINK, role: "edit" }, SECRET, now, 60);
    expect(verifyCollabToken(token, `${SECRET}-other`, now)).toMatchObject({ ok: false, reason: "bad-signature" });
    expect(verifyCollabToken(token, SECRET, now + 61_000)).toMatchObject({ ok: false, reason: "expired" });
    expect(verifyCollabToken("nope", SECRET, now)).toMatchObject({ ok: false, reason: "malformed" });
    expect(verifyCollabToken("a.b.c", SECRET, now)).toMatchObject({ ok: false, reason: "malformed" });
  });
});

describe("collab protocol enforcement", () => {
  function target(doc = new Y.Doc()) {
    return { doc, awareness: new awarenessProtocol.Awareness(doc) };
  }

  function updateMessage(build: (doc: Y.Doc) => void): Uint8Array {
    const client = new Y.Doc();
    build(client);
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MESSAGE_SYNC);
    syncProtocol.writeUpdate(encoder, Y.encodeStateAsUpdate(client));
    return encoding.toUint8Array(encoder);
  }

  function syncStep2Message(build: (doc: Y.Doc) => void): Uint8Array {
    const client = new Y.Doc();
    build(client);
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MESSAGE_SYNC);
    syncProtocol.writeSyncStep2(encoder, client);
    return encoding.toUint8Array(encoder);
  }

  it("applies updates from editors", () => {
    const server = target();
    const result = handleMessage(server, updateMessage((d) => addShapes(d, [rect("r1")])), { canWrite: true, origin: "peer" });
    expect(result.rejectedWrite).toBe(false);
    expect(readShapes(server.doc).map((s) => s.id)).toEqual(["r1"]);
  });

  it("drops updates and sync step 2 from viewers", () => {
    const server = target();
    const viaUpdate = handleMessage(server, updateMessage((d) => addShapes(d, [rect("r1")])), { canWrite: false, origin: "peer" });
    const viaStep2 = handleMessage(server, syncStep2Message((d) => addShapes(d, [rect("r2")])), { canWrite: false, origin: "peer" });
    expect(viaUpdate.rejectedWrite).toBe(true);
    expect(viaStep2.rejectedWrite).toBe(true);
    expect(readShapes(server.doc)).toEqual([]);
  });

  it("still lets viewers read the document", () => {
    const doc = new Y.Doc();
    addShapes(doc, [rect("r1")]);
    const server = target(doc);
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MESSAGE_SYNC);
    syncProtocol.writeSyncStep1(encoder, new Y.Doc());
    const { reply } = handleMessage(server, encoding.toUint8Array(encoder), { canWrite: false, origin: "peer" });
    expect(reply).not.toBeNull();
    expect(reply!.byteLength).toBeGreaterThan(10);
  });
});
