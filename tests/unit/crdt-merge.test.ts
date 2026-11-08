import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import { addShapes, deleteShapes, getTitle, readShape, readShapes, setTitle, updateShapes } from "@/lib/board/doc";
import type { Shape } from "@/lib/board/shapes";
import { forkedPeers, rect, sticky, sync } from "./helpers";

describe("CRDT merge of concurrent edits", () => {
  it("keeps shapes added concurrently by different users", () => {
    const { a, b } = forkedPeers();
    addShapes(a, [rect("from-a")]);
    addShapes(b, [sticky("from-b")]);
    sync(a, b);

    expect(readShapes(a).map((s) => s.id).sort()).toEqual(["from-a", "from-b"]);
    expect(readShapes(b)).toEqual(readShapes(a));
  });

  it("merges concurrent edits to different fields of the same shape", () => {
    const { a, b } = forkedPeers((doc) => addShapes(doc, [rect("r1", { text: "Draft" })]));
    updateShapes(a, [{ id: "r1", patch: { x: 300, y: 120 } }]); // A moves it
    updateShapes(b, [{ id: "r1", patch: { color: "sage", text: "Final" } }]); // B restyles and renames it
    sync(a, b);

    for (const doc of [a, b]) {
      expect(readShape(doc, "r1")).toMatchObject({ x: 300, y: 120, color: "sage", text: "Final" });
    }
  });

  it("resolves conflicting writes to the same field identically on every peer", () => {
    const { a, b } = forkedPeers((doc) => addShapes(doc, [rect("r1")]));
    updateShapes(a, [{ id: "r1", patch: { x: 111 } }]);
    updateShapes(b, [{ id: "r1", patch: { x: 222 } }]);
    sync(a, b);

    const xa = (readShape(a, "r1") as Shape & { x: number }).x;
    const xb = (readShape(b, "r1") as Shape & { x: number }).x;
    expect(xa).toBe(xb);
    expect([111, 222]).toContain(xa);
  });

  it("converges regardless of the order updates arrive in", () => {
    const base = new Y.Doc();
    addShapes(base, [rect("r1"), sticky("s1")]);
    const baseState = Y.encodeStateAsUpdate(base);

    const peers = [new Y.Doc(), new Y.Doc(), new Y.Doc()];
    peers.forEach((p) => Y.applyUpdate(p, baseState));
    const captured: Uint8Array[][] = peers.map(() => []);
    peers.forEach((p, i) => p.on("update", (u: Uint8Array) => captured[i].push(u)));

    updateShapes(peers[0], [{ id: "r1", patch: { x: 50 } }]);
    updateShapes(peers[1], [{ id: "s1", patch: { text: "Hello" } }]);
    deleteShapes(peers[2], ["r1"]);
    addShapes(peers[2], [sticky("s2")]);

    const all = captured.flat();
    const forward = new Y.Doc();
    const backward = new Y.Doc();
    Y.applyUpdate(forward, baseState);
    Y.applyUpdate(backward, baseState);
    all.forEach((u) => Y.applyUpdate(forward, u));
    [...all].reverse().forEach((u) => Y.applyUpdate(backward, u));

    expect(readShapes(forward)).toEqual(readShapes(backward));
    expect(readShapes(forward).map((s) => s.id).sort()).toEqual(["s1", "s2"]);
  });

  it("lets a delete win over a concurrent edit of the deleted shape", () => {
    const { a, b } = forkedPeers((doc) => addShapes(doc, [rect("r1")]));
    deleteShapes(a, ["r1"]);
    updateShapes(b, [{ id: "r1", patch: { x: 999 } }]);
    sync(a, b);

    expect(readShape(a, "r1")).toBeUndefined();
    expect(readShape(b, "r1")).toBeUndefined();
  });

  it("detaches an arrow when the shape it points at is deleted while another user restyles the arrow", () => {
    const { a, b } = forkedPeers((doc) =>
      addShapes(doc, [
        rect("from", { x: 0, y: 0 }),
        rect("to", { x: 400, y: 0 }),
        {
          id: "arrow",
          type: "arrow",
          z: 3,
          color: "ink",
          size: "m",
          start: { x: 50, y: 40, bind: "from" },
          end: { x: 450, y: 40, bind: "to" },
        },
      ]),
    );
    deleteShapes(a, ["to"]);
    updateShapes(b, [{ id: "arrow", patch: { color: "clay" } }]);
    sync(a, b);

    for (const doc of [a, b]) {
      const arrow = readShape(doc, "arrow");
      expect(arrow).toMatchObject({ type: "arrow", color: "clay", start: { bind: "from" }, end: { bind: null } });
    }
  });

  it("merges a concurrent title rename deterministically", () => {
    const { a, b } = forkedPeers((doc) => setTitle(doc, "Planning"));
    setTitle(a, "Q3 Planning");
    setTitle(b, "Q3 Plan");
    sync(a, b);
    expect(getTitle(a)).toBe(getTitle(b));
  });

  it("ignores malformed shape data written by an outdated or hostile client", () => {
    const { a, b } = forkedPeers();
    const bad = new Y.Map<unknown>();
    bad.set("id", "bad");
    bad.set("type", "rect");
    bad.set("x", "not-a-number");
    a.getMap("shapes").set("bad", bad);
    addShapes(a, [rect("good")]);
    sync(a, b);
    expect(readShapes(b).map((s) => s.id)).toEqual(["good"]);
  });
});
