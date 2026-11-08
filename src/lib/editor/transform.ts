import { mapBox, mapPoint, resolveArrow, type Box } from "../board/geometry";
import type { ArrowEndpoint, Shape, ShapeLookup } from "../board/shapes";
import type { ShapePatch } from "../board/doc";
import { FONT_SIZE } from "../board/styles";
import { textBlockHeight, wrapText, type Measure } from "../board/text-layout";

export interface ShapeChange {
  id: string;
  patch: ShapePatch;
}

/**
 * Moves shapes by (dx, dy) from their state at the start of the gesture. Arrow endpoints bound to a
 * shape that is not moving are detached at their current position, so the arrow moves as a whole.
 */
export function translateShapes(initial: Shape[], dx: number, dy: number, lookup: ShapeLookup): ShapeChange[] {
  const moving = new Set(initial.map((s) => s.id));
  return initial.map((shape) => {
    if (shape.type !== "arrow") return { id: shape.id, patch: { x: shape.x + dx, y: shape.y + dy } };
    const resolved = resolveArrow(shape, lookup);
    const move = (endpoint: ArrowEndpoint, drawn: { x: number; y: number }): ArrowEndpoint =>
      endpoint.bind && moving.has(endpoint.bind)
        ? endpoint
        : { x: drawn.x + dx, y: drawn.y + dy, bind: null };
    return { id: shape.id, patch: { start: move(shape.start, resolved.start), end: move(shape.end, resolved.end) } };
  });
}

/** Scales shapes proportionally from the selection box `from` into `to`. */
export function resizeShapes(initial: Shape[], from: Box, to: Box, measure: Measure, lookup: ShapeLookup): ShapeChange[] {
  return initial.map((shape) => {
    switch (shape.type) {
      case "arrow": {
        const resolved = resolveArrow(shape, lookup);
        const map = (endpoint: ArrowEndpoint, drawn: { x: number; y: number }): ArrowEndpoint =>
          endpoint.bind ? endpoint : { ...mapPoint(drawn, from, to), bind: null };
        return { id: shape.id, patch: { start: map(shape.start, resolved.start), end: map(shape.end, resolved.end) } };
      }
      case "pen": {
        const next = mapBox(shape, from, to);
        const sx = next.w / shape.w;
        const sy = next.h / shape.h;
        const points = shape.points.map(([px, py]) => [px * sx, py * sy] as [number, number]);
        return { id: shape.id, patch: { ...next, points } };
      }
      case "text": {
        const next = mapBox(shape, from, to);
        return { id: shape.id, patch: { x: next.x, y: next.y, w: next.w, h: textHeight(shape.text, next.w, shape.size, measure) } };
      }
      default:
        return { id: shape.id, patch: mapBox(shape, from, to) };
    }
  });
}

export function textHeight(text: string, width: number, size: keyof typeof FONT_SIZE, measure: Measure): number {
  const fontSize = FONT_SIZE[size];
  return textBlockHeight(wrapText(text, width, fontSize, measure).length, fontSize);
}
