import { describe, expect, it } from "vitest";
import type { Shape } from "@/lib/board/shapes";
import { approximateMeasure, fitText, wrapText } from "@/lib/board/text-layout";
import { instantiateShapes, parseClipboard, serializeClipboard } from "@/lib/editor/clipboard";
import { rect } from "./helpers";

// approximateMeasure: 0.55em per character → at 10px, 1 char = 5.5px.
describe("text layout", () => {
  it("wraps on word boundaries and keeps explicit line breaks", () => {
    expect(wrapText("one two three", 44, 10, approximateMeasure)).toEqual(["one two", "three"]);
    expect(wrapText("a\n\nb", 1000, 10, approximateMeasure)).toEqual(["a", "", "b"]);
  });

  it("breaks words that are longer than a line", () => {
    const lines = wrapText("abcdefghij", 22, 10, approximateMeasure);
    expect(lines.join("")).toBe("abcdefghij");
    expect(lines.every((l) => approximateMeasure(l, 10) <= 22)).toBe(true);
  });

  it("shrinks text until it fits a sticky note", () => {
    const short = fitText("Hi", 168, 168, approximateMeasure);
    const long = fitText("word ".repeat(60), 168, 168, approximateMeasure);
    expect(short.fontSize).toBeGreaterThan(long.fontSize);
  });
});

describe("clipboard", () => {
  const shapes: Shape[] = [
    rect("a", { x: 0, y: 0, z: 1 }),
    rect("b", { x: 300, y: 0, z: 2 }),
    { id: "arrow", type: "arrow", z: 3, color: "ink", size: "m", start: { x: 0, y: 0, bind: "a" }, end: { x: 0, y: 0, bind: "b" } },
  ];
  const lookup = (id: string) => shapes.find((s) => s.id === id);

  it("round-trips shapes through the clipboard format", () => {
    const text = serializeClipboard(shapes, lookup);
    expect(parseClipboard(text)).toEqual(shapes);
  });

  it("rejects text that is not a valid payload", () => {
    expect(parseClipboard("hello world")).toBeNull();
    expect(parseClipboard(JSON.stringify({ kind: "whiteboard-kit/shapes", version: 1, shapes: [{ id: "x", type: "rect" }] }))).toBeNull();
  });

  it("detaches arrow ends whose target was not copied", () => {
    const text = serializeClipboard([shapes[0], shapes[2]], lookup);
    const arrow = parseClipboard(text)!.find((s) => s.type === "arrow")!;
    expect(arrow).toMatchObject({ start: { bind: "a" }, end: { bind: null } });
  });

  it("assigns new ids, offsets positions and remaps bindings on paste", () => {
    let n = 0;
    const pasted = instantiateShapes(shapes, { offset: { x: 24, y: 24 }, baseZ: 10, createId: () => `new-${++n}` });
    expect(pasted.map((s) => s.id)).toEqual(["new-1", "new-2", "new-3"]);
    expect(pasted[0]).toMatchObject({ x: 24, y: 24, z: 11 });
    expect(pasted[2]).toMatchObject({ start: { bind: "new-1" }, end: { bind: "new-2" } });
  });
});
