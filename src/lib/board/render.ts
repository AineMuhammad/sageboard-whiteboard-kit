import { resolveArrow, type Point } from "./geometry";
import type { ArrowShape, EllipseShape, PenShape, RectShape, Shape, ShapeLookup, StickyShape, TextShape } from "./shapes";
import {
  FONT_FAMILY,
  FONT_SIZE,
  INK_TEXT,
  LINE_HEIGHT,
  PALETTE,
  SHAPE_TEXT_PADDING,
  STICKY_PADDING,
  STROKE_WIDTH,
} from "./styles";
import { fitText, textBlockHeight, wrapText, type Measure } from "./text-layout";

/**
 * A framework-free description of SVG output. The live canvas renders these nodes with React and
 * the exporter serializes them to a string, so what you see is exactly what you export.
 * Attribute names use React's camelCase; the serializer converts them to SVG names.
 */
export interface SvgNode {
  tag: string;
  attrs: Record<string, string | number>;
  children?: SvgNode[];
  text?: string;
}

export interface RenderContext {
  measure: Measure;
  lookup: ShapeLookup;
}

const STICKY_SHADOW_ID = "wb-sticky-shadow";

export const SVG_DEFS: SvgNode = {
  tag: "defs",
  attrs: {},
  children: [
    {
      tag: "filter",
      attrs: { id: STICKY_SHADOW_ID, x: "-25%", y: "-20%", width: "150%", height: "160%" },
      // A tight contact shadow plus a soft ambient one reads as paper resting on the canvas.
      children: [
        { tag: "feDropShadow", attrs: { dx: 0, dy: 1, stdDeviation: 0.8, floodColor: "#1F2A22", floodOpacity: 0.16 } },
        { tag: "feDropShadow", attrs: { dx: 0, dy: 8, stdDeviation: 8, floodColor: "#1F2A22", floodOpacity: 0.13 } },
      ],
    },
  ],
};

export function renderShape(shape: Shape, ctx: RenderContext): SvgNode {
  const children = renderShapeBody(shape, ctx);
  return { tag: "g", attrs: { "data-shape-id": shape.id }, children };
}

function renderShapeBody(shape: Shape, ctx: RenderContext): SvgNode[] {
  switch (shape.type) {
    case "sticky":
      return renderSticky(shape, ctx);
    case "rect":
    case "ellipse":
      return renderGeo(shape, ctx);
    case "text":
      return renderText(shape, ctx);
    case "pen":
      return [renderPen(shape)];
    case "arrow":
      return renderArrow(shape, ctx);
  }
}

function renderSticky(shape: StickyShape, ctx: RenderContext): SvgNode[] {
  const color = PALETTE[shape.color];
  const nodes: SvgNode[] = [
    {
      tag: "rect",
      attrs: {
        x: shape.x,
        y: shape.y,
        width: shape.w,
        height: shape.h,
        rx: 4,
        fill: color.tint,
        filter: `url(#${STICKY_SHADOW_ID})`,
      },
    },
  ];
  const inner = innerBox(shape, STICKY_PADDING);
  const fitted = fitText(shape.text, inner.w, inner.h, ctx.measure);
  if (shape.text) nodes.push(centeredText(fitted.lines, fitted.fontSize, inner, INK_TEXT));
  return nodes;
}

function renderGeo(shape: RectShape | EllipseShape, ctx: RenderContext): SvgNode[] {
  const color = PALETTE[shape.color];
  const strokeWidth = STROKE_WIDTH[shape.size];
  const fill = shape.fill === "solid" ? color.stroke : shape.fill === "tint" ? color.tint : "none";
  const paint = { fill, stroke: color.stroke, strokeWidth };
  const outline: SvgNode =
    shape.type === "rect"
      ? { tag: "rect", attrs: { x: shape.x, y: shape.y, width: shape.w, height: shape.h, rx: 10, ...paint } }
      : {
          tag: "ellipse",
          attrs: { cx: shape.x + shape.w / 2, cy: shape.y + shape.h / 2, rx: shape.w / 2, ry: shape.h / 2, ...paint },
        };
  if (!shape.text) return [outline];

  // Text inside an ellipse uses the inscribed rectangle (≈ 70% of the bounds).
  const inset = shape.type === "ellipse" ? Math.min(shape.w, shape.h) * 0.15 : 0;
  const inner = innerBox(shape, SHAPE_TEXT_PADDING + inset);
  const fitted = fitText(shape.text, inner.w, inner.h, ctx.measure);
  const textColor = shape.fill === "solid" ? color.onSolid : INK_TEXT;
  return [outline, centeredText(fitted.lines, fitted.fontSize, inner, textColor)];
}

function renderText(shape: TextShape, ctx: RenderContext): SvgNode[] {
  const fontSize = FONT_SIZE[shape.size];
  const lines = wrapText(shape.text, shape.w, fontSize, ctx.measure);
  return [textLines(lines, fontSize, shape.x, shape.y, "start", PALETTE[shape.color].stroke)];
}

function renderPen(shape: PenShape): SvgNode {
  const color = PALETTE[shape.color].stroke;
  const width = STROKE_WIDTH[shape.size];
  const abs: Point[] = shape.points.map(([px, py]) => ({ x: shape.x + px, y: shape.y + py }));
  if (abs.length === 1) {
    return { tag: "circle", attrs: { cx: abs[0].x, cy: abs[0].y, r: width / 2, fill: color } };
  }
  return {
    tag: "path",
    attrs: {
      d: smoothPath(abs),
      fill: "none",
      stroke: color,
      strokeWidth: width,
      strokeLinecap: "round",
      strokeLinejoin: "round",
    },
  };
}

function renderArrow(shape: ArrowShape, ctx: RenderContext): SvgNode[] {
  const color = PALETTE[shape.color].stroke;
  const width = STROKE_WIDTH[shape.size];
  const { start, end } = resolveArrow(shape, ctx.lookup);
  const angle = Math.atan2(end.y - start.y, end.x - start.x);
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  const headLength = Math.min(length * 0.6, 10 + width * 2.5);
  const spread = Math.PI / 7;
  const left = { x: end.x - headLength * Math.cos(angle - spread), y: end.y - headLength * Math.sin(angle - spread) };
  const right = { x: end.x - headLength * Math.cos(angle + spread), y: end.y - headLength * Math.sin(angle + spread) };
  // Stop the shaft inside the head so the tip stays sharp at thick stroke widths.
  const shaftEnd = {
    x: end.x - Math.cos(angle) * headLength * 0.6,
    y: end.y - Math.sin(angle) * headLength * 0.6,
  };
  return [
    {
      tag: "path",
      attrs: {
        d: `M${fmt(start.x)} ${fmt(start.y)} L${fmt(shaftEnd.x)} ${fmt(shaftEnd.y)}`,
        fill: "none",
        stroke: color,
        strokeWidth: width,
        strokeLinecap: "round",
      },
    },
    {
      tag: "path",
      attrs: {
        d: `M${fmt(end.x)} ${fmt(end.y)} L${fmt(left.x)} ${fmt(left.y)} L${fmt(right.x)} ${fmt(right.y)} Z`,
        fill: color,
        stroke: color,
        strokeWidth: width * 0.6,
        strokeLinejoin: "round",
      },
    },
  ];
}

/** Quadratic smoothing through segment midpoints keeps freehand strokes free of jagged corners. */
function smoothPath(points: Point[]): string {
  if (points.length < 3) {
    return points.map((p, i) => `${i === 0 ? "M" : "L"}${fmt(p.x)} ${fmt(p.y)}`).join(" ");
  }
  let d = `M${fmt(points[0].x)} ${fmt(points[0].y)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const mid = { x: (points[i].x + points[i + 1].x) / 2, y: (points[i].y + points[i + 1].y) / 2 };
    d += ` Q${fmt(points[i].x)} ${fmt(points[i].y)} ${fmt(mid.x)} ${fmt(mid.y)}`;
  }
  const last = points[points.length - 1];
  return `${d} L${fmt(last.x)} ${fmt(last.y)}`;
}

function innerBox(shape: { x: number; y: number; w: number; h: number }, padding: number) {
  return {
    x: shape.x + padding,
    y: shape.y + padding,
    w: Math.max(1, shape.w - padding * 2),
    h: Math.max(1, shape.h - padding * 2),
  };
}

function centeredText(
  lines: string[],
  fontSize: number,
  box: { x: number; y: number; w: number; h: number },
  fill: string,
): SvgNode {
  const blockHeight = textBlockHeight(lines.length, fontSize);
  const top = box.y + (box.h - blockHeight) / 2;
  return textLines(lines, fontSize, box.x + box.w / 2, top, "middle", fill);
}

function textLines(
  lines: string[],
  fontSize: number,
  x: number,
  top: number,
  anchor: "start" | "middle",
  fill: string,
): SvgNode {
  const lineHeight = fontSize * LINE_HEIGHT;
  // Baseline sits ~80% down the em box, centered within the line's leading.
  const firstBaseline = top + (lineHeight - fontSize) / 2 + fontSize * 0.8;
  return {
    tag: "text",
    attrs: { fontFamily: FONT_FAMILY, fontSize, fill, textAnchor: anchor },
    children: lines.map((line, i) => ({
      tag: "tspan",
      attrs: { x: fmt(x), y: fmt(firstBaseline + i * lineHeight) },
      // A non-breaking space keeps empty lines from collapsing.
      text: line === "" ? " " : line,
    })),
  };
}

export function fmt(n: number): number {
  return Math.round(n * 100) / 100;
}
