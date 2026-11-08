import type { ArrowShape, BoxedShape, Shape, ShapeLookup } from "./shapes";
import { isBindable } from "./shapes";
import { STROKE_WIDTH } from "./styles";

export interface Point {
  x: number;
  y: number;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Handle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";
export const HANDLES: Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

const MIN_SHAPE_SIZE = 8;
/** Gap between an arrow tip and the edge of the shape it points at. */
const ARROW_GAP = 6;

export function boxFromPoints(a: Point, b: Point): Box {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(a.x - b.x),
    h: Math.abs(a.y - b.y),
  };
}

export function unionBoxes(boxes: Box[]): Box | null {
  if (boxes.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const b of boxes) {
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.w);
    maxY = Math.max(maxY, b.y + b.h);
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

export function boxesIntersect(a: Box, b: Box): boolean {
  return a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;
}

export function boxContainsPoint(b: Box, p: Point, tolerance = 0): boolean {
  return (
    p.x >= b.x - tolerance &&
    p.x <= b.x + b.w + tolerance &&
    p.y >= b.y - tolerance &&
    p.y <= b.y + b.h + tolerance
  );
}

export function expandBox(b: Box, by: number): Box {
  return { x: b.x - by, y: b.y - by, w: b.w + by * 2, h: b.h + by * 2 };
}

export function boxCenter(b: Box): Point {
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
}

export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Where a ray from the box center towards `toward` leaves the shape outline. */
function edgePoint(shape: BoxedShape, toward: Point): Point {
  const c = boxCenter(shape);
  const dx = toward.x - c.x;
  const dy = toward.y - c.y;
  if (dx === 0 && dy === 0) return c;
  const rx = shape.w / 2 + ARROW_GAP;
  const ry = shape.h / 2 + ARROW_GAP;
  let t: number;
  if (shape.type === "ellipse") {
    t = 1 / Math.sqrt((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry));
  } else {
    t = Math.min(dx === 0 ? Infinity : rx / Math.abs(dx), dy === 0 ? Infinity : ry / Math.abs(dy));
  }
  // If the target point is inside the shape, aim at the center instead of overshooting.
  if (t >= 1) return toward;
  return { x: c.x + dx * t, y: c.y + dy * t };
}

function boundTarget(endpoint: ArrowShape["start"], lookup: ShapeLookup): BoxedShape | null {
  if (!endpoint.bind) return null;
  const target = lookup(endpoint.bind);
  return target && isBindable(target) ? target : null;
}

/** Resolves the drawn start/end of an arrow, following any shapes it is attached to. */
export function resolveArrow(arrow: ArrowShape, lookup: ShapeLookup): { start: Point; end: Point } {
  const startTarget = boundTarget(arrow.start, lookup);
  const endTarget = boundTarget(arrow.end, lookup);
  const startAnchor = startTarget ? boxCenter(startTarget) : { x: arrow.start.x, y: arrow.start.y };
  const endAnchor = endTarget ? boxCenter(endTarget) : { x: arrow.end.x, y: arrow.end.y };

  if (startTarget && startTarget === endTarget) {
    return { start: { x: arrow.start.x, y: arrow.start.y }, end: { x: arrow.end.x, y: arrow.end.y } };
  }
  return {
    start: startTarget ? edgePoint(startTarget, endAnchor) : startAnchor,
    end: endTarget ? edgePoint(endTarget, startAnchor) : endAnchor,
  };
}

export function shapeBounds(shape: Shape, lookup: ShapeLookup): Box {
  if (shape.type !== "arrow") return { x: shape.x, y: shape.y, w: shape.w, h: shape.h };
  const { start, end } = resolveArrow(shape, lookup);
  return boxFromPoints(start, end);
}

export function hitTestShape(shape: Shape, p: Point, tolerance: number, lookup: ShapeLookup): boolean {
  switch (shape.type) {
    case "arrow": {
      const { start, end } = resolveArrow(shape, lookup);
      return distanceToSegment(p, start, end) <= tolerance + STROKE_WIDTH[shape.size];
    }
    case "pen": {
      if (!boxContainsPoint(shape, p, tolerance + STROKE_WIDTH[shape.size])) return false;
      const reach = tolerance + STROKE_WIDTH[shape.size];
      const pts = shape.points;
      if (pts.length === 1) return Math.hypot(p.x - shape.x - pts[0][0], p.y - shape.y - pts[0][1]) <= reach;
      for (let i = 1; i < pts.length; i++) {
        const a = { x: shape.x + pts[i - 1][0], y: shape.y + pts[i - 1][1] };
        const b = { x: shape.x + pts[i][0], y: shape.y + pts[i][1] };
        if (distanceToSegment(p, a, b) <= reach) return true;
      }
      return false;
    }
    case "ellipse": {
      const rx = shape.w / 2 + tolerance;
      const ry = shape.h / 2 + tolerance;
      const c = boxCenter(shape);
      return ((p.x - c.x) ** 2) / (rx * rx) + ((p.y - c.y) ** 2) / (ry * ry) <= 1;
    }
    default:
      return boxContainsPoint(shape, p, tolerance);
  }
}

/** Shapes are expected in paint order (back to front); the front-most hit wins. */
export function topShapeAt(
  shapes: Shape[],
  p: Point,
  tolerance: number,
  lookup: ShapeLookup,
  filter: (s: Shape) => boolean = () => true,
): Shape | null {
  for (let i = shapes.length - 1; i >= 0; i--) {
    const s = shapes[i];
    if (filter(s) && hitTestShape(s, p, tolerance, lookup)) return s;
  }
  return null;
}

export function shapesInBox(shapes: Shape[], box: Box, lookup: ShapeLookup): Shape[] {
  return shapes.filter((s) => boxesIntersect(box, shapeBounds(s, lookup)));
}

/** Resizes `box` by dragging `handle` by (dx, dy). Opposite edges stay fixed. */
export function resizeBox(box: Box, handle: Handle, dx: number, dy: number, keepAspect = false): Box {
  let { x, y, w, h } = box;
  if (handle.includes("e")) w = box.w + dx;
  if (handle.includes("w")) w = box.w - dx;
  if (handle.includes("s")) h = box.h + dy;
  if (handle.includes("n")) h = box.h - dy;

  if (keepAspect && box.w > 0 && box.h > 0) {
    const ratio = box.w / box.h;
    const horizontalOnly = handle === "e" || handle === "w";
    const verticalOnly = handle === "n" || handle === "s";
    if (horizontalOnly || (!verticalOnly && Math.abs(w / box.w) > Math.abs(h / box.h))) h = w / ratio;
    else w = h * ratio;
  }

  w = Math.max(MIN_SHAPE_SIZE, w);
  h = Math.max(MIN_SHAPE_SIZE, h);
  if (handle.includes("w")) x = box.x + box.w - w;
  if (handle.includes("n")) y = box.y + box.h - h;
  if (keepAspect && (handle === "e" || handle === "w")) y = box.y + (box.h - h) / 2;
  if (keepAspect && (handle === "n" || handle === "s")) x = box.x + (box.w - w) / 2;
  return { x, y, w, h };
}

/** Maps a point from one box into another proportionally (used for group resize). */
export function mapPoint(p: Point, from: Box, to: Box): Point {
  const sx = from.w === 0 ? 1 : to.w / from.w;
  const sy = from.h === 0 ? 1 : to.h / from.h;
  return { x: to.x + (p.x - from.x) * sx, y: to.y + (p.y - from.y) * sy };
}

export function mapBox(b: Box, from: Box, to: Box): Box {
  const a = mapPoint({ x: b.x, y: b.y }, from, to);
  const c = mapPoint({ x: b.x + b.w, y: b.y + b.h }, from, to);
  return {
    x: a.x,
    y: a.y,
    w: Math.max(MIN_SHAPE_SIZE, c.x - a.x),
    h: Math.max(MIN_SHAPE_SIZE, c.y - a.y),
  };
}

/** Builds pen geometry (bounds + relative points) from absolute canvas points. */
export function normalizePen(points: Point[]): { x: number; y: number; w: number; h: number; points: [number, number][] } {
  const box = unionBoxes(points.map((p) => ({ x: p.x, y: p.y, w: 0, h: 0 }))) ?? { x: 0, y: 0, w: 0, h: 0 };
  return {
    x: box.x,
    y: box.y,
    w: Math.max(1, box.w),
    h: Math.max(1, box.h),
    points: points.map((p) => [round(p.x - box.x), round(p.y - box.y)]),
  };
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}
