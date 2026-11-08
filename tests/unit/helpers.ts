import * as Y from "yjs";
import type { Shape } from "@/lib/board/shapes";

const REMOTE = "remote";

/** Two peers that have both seen `initial`, then go offline from each other. */
export function forkedPeers(initial: (doc: Y.Doc) => void = () => {}) {
  const a = new Y.Doc();
  const b = new Y.Doc();
  initial(a);
  Y.applyUpdate(b, Y.encodeStateAsUpdate(a), REMOTE);
  return { a, b };
}

/** Exchanges missing updates in both directions, like a reconnect through the server. */
export function sync(...docs: Y.Doc[]): void {
  for (const from of docs) {
    for (const to of docs) {
      if (from === to) continue;
      Y.applyUpdate(to, Y.encodeStateAsUpdate(from, Y.encodeStateVector(to)), REMOTE);
    }
  }
}

/** Live-links two docs so every update is forwarded immediately. */
export function connect(a: Y.Doc, b: Y.Doc): () => void {
  const forwardAB = (update: Uint8Array, origin: unknown) => origin !== REMOTE && Y.applyUpdate(b, update, REMOTE);
  const forwardBA = (update: Uint8Array, origin: unknown) => origin !== REMOTE && Y.applyUpdate(a, update, REMOTE);
  a.on("update", forwardAB);
  b.on("update", forwardBA);
  return () => {
    a.off("update", forwardAB);
    b.off("update", forwardBA);
  };
}

export function rect(id: string, overrides: Partial<Shape> = {}): Shape {
  return {
    id,
    type: "rect",
    x: 0,
    y: 0,
    w: 100,
    h: 80,
    z: 1,
    color: "ink",
    text: "",
    fill: "tint",
    size: "m",
    ...overrides,
  } as Shape;
}

export function sticky(id: string, overrides: Partial<Shape> = {}): Shape {
  return { id, type: "sticky", x: 0, y: 0, w: 200, h: 200, z: 1, color: "butter", text: "", ...overrides } as Shape;
}
