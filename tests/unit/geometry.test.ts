import { describe, expect, it } from "vitest";
import {
  hitTestShape,
  mapBox,
  normalizePen,
  resizeBox,
  resolveArrow,
  shapesInBox,
  topShapeAt,
  unionBoxes,
} from "@/lib/board/geometry";
import type { ArrowShape, Shape } from "@/lib/board/shapes";
import { fitCamera, screenToWorld, worldToScreen, zoomAt } from "@/lib/editor/camera";
import { rect } from "./helpers";

const lookupFrom = (shapes: Shape[]) => (id: string) => shapes.find((s) => s.id === id);

describe("geometry", () => {
  it("unions boxes", () => {
    expect(unionBoxes([{ x: 0, y: 0, w: 10, h: 10 }, { x: 20, y: -5, w: 5, h: 5 }])).toEqual({ x: 0, y: -5, w: 25, h: 15 });
    expect(unionBoxes([])).toBeNull();
  });

  it("resizes from any handle while keeping the opposite edge fixed", () => {
    const box = { x: 0, y: 0, w: 100, h: 50 };
    expect(resizeBox(box, "se", 20, 10)).toEqual({ x: 0, y: 0, w: 120, h: 60 });
    expect(resizeBox(box, "nw", 20, 10)).toEqual({ x: 20, y: 10, w: 80, h: 40 });
    expect(resizeBox(box, "e", -500, 0).w).toBe(8); // clamps instead of flipping
    expect(resizeBox(box, "se", 100, 0, true)).toEqual({ x: 0, y: 0, w: 200, h: 100 });
  });

  it("maps a box proportionally for group resize", () => {
    const from = { x: 0, y: 0, w: 100, h: 100 };
    const to = { x: 0, y: 0, w: 200, h: 50 };
    expect(mapBox({ x: 50, y: 50, w: 50, h: 50 }, from, to)).toEqual({ x: 100, y: 25, w: 100, h: 25 });
  });

  it("hit-tests ellipses by their outline, not their bounding box", () => {
    const ellipse: Shape = { id: "e", type: "ellipse", x: 0, y: 0, w: 100, h: 100, z: 1, color: "ink", text: "", fill: "none", size: "m" };
    expect(hitTestShape(ellipse, { x: 50, y: 50 }, 0, () => undefined)).toBe(true);
    expect(hitTestShape(ellipse, { x: 3, y: 3 }, 0, () => undefined)).toBe(false);
  });

  it("picks the front-most shape", () => {
    const shapes = [rect("back", { z: 1 }), rect("front", { z: 2 })];
    expect(topShapeAt(shapes, { x: 10, y: 10 }, 0, lookupFrom(shapes))?.id).toBe("front");
    expect(topShapeAt(shapes, { x: 500, y: 500 }, 0, lookupFrom(shapes))).toBeNull();
  });

  it("selects shapes touched by a marquee", () => {
    const shapes = [rect("a", { x: 0, y: 0 }), rect("b", { x: 500, y: 500 })];
    expect(shapesInBox(shapes, { x: -10, y: -10, w: 50, h: 50 }, lookupFrom(shapes)).map((s) => s.id)).toEqual(["a"]);
  });

  it("attaches arrow ends to the outline of bound shapes and follows them", () => {
    const from = rect("from", { x: 0, y: 0, w: 100, h: 100 });
    const to = rect("to", { x: 300, y: 0, w: 100, h: 100 });
    const arrow: ArrowShape = {
      id: "a",
      type: "arrow",
      z: 3,
      color: "ink",
      size: "m",
      start: { x: 0, y: 0, bind: "from" },
      end: { x: 0, y: 0, bind: "to" },
    };
    const { start, end } = resolveArrow(arrow, lookupFrom([from, to]));
    expect(start).toEqual({ x: 106, y: 50 }); // right edge + 6px gap
    expect(end).toEqual({ x: 294, y: 50 }); // left edge - 6px gap

    const moved = { ...to, y: 300 } as Shape;
    const after = resolveArrow(arrow, lookupFrom([from, moved]));
    expect(after.end.y).toBeLessThan(350);
    expect(after.end.y).toBeGreaterThan(after.start.y);
  });

  it("falls back to stored coordinates when a bound shape is missing", () => {
    const arrow: ArrowShape = {
      id: "a",
      type: "arrow",
      z: 1,
      color: "ink",
      size: "m",
      start: { x: 1, y: 2, bind: "gone" },
      end: { x: 30, y: 40, bind: null },
    };
    expect(resolveArrow(arrow, () => undefined)).toEqual({ start: { x: 1, y: 2 }, end: { x: 30, y: 40 } });
  });

  it("normalizes pen points relative to their bounds", () => {
    const pen = normalizePen([{ x: 10, y: 20 }, { x: 30, y: 5 }]);
    expect(pen).toEqual({ x: 10, y: 5, w: 20, h: 15, points: [[0, 15], [20, 0]] });
  });
});

describe("camera", () => {
  it("round-trips between screen and world space", () => {
    const cam = { x: 40, y: -20, z: 2 };
    const world = { x: 13, y: 7 };
    expect(screenToWorld(worldToScreen(world, cam), cam)).toEqual(world);
  });

  it("keeps the point under the cursor fixed while zooming", () => {
    const cam = { x: 0, y: 0, z: 1 };
    const cursor = { x: 200, y: 100 };
    const before = screenToWorld(cursor, cam);
    const after = screenToWorld(cursor, zoomAt(cam, cursor, 3));
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  it("fits content into the viewport without zooming past 100%", () => {
    const cam = fitCamera({ x: 0, y: 0, w: 100, h: 100 }, { w: 1000, h: 800 });
    expect(cam.z).toBe(1);
    const big = fitCamera({ x: 0, y: 0, w: 4000, h: 1000 }, { w: 1000, h: 800 }, 0);
    expect(big.z).toBeCloseTo(0.25);
  });
});
