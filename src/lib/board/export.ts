import { shapeBounds, unionBoxes, expandBox, type Box } from "./geometry";
import { renderShape, SVG_DEFS, fmt, type SvgNode } from "./render";
import type { Shape } from "./shapes";
import { STROKE_WIDTH } from "./styles";
import type { Measure } from "./text-layout";

export interface ExportOptions {
  measure: Measure;
  /** Background fill, or null for transparent. */
  background?: string | null;
  padding?: number;
  /** Export only these shapes (arrows still resolve against the whole board). */
  onlyIds?: ReadonlySet<string>;
}

export interface SvgExport {
  svg: string;
  width: number;
  height: number;
}

const SVG_ATTR_EXCEPTIONS = new Set(["viewBox", "preserveAspectRatio", "stdDeviation", "data-shape-id"]);

function attrName(key: string): string {
  if (SVG_ATTR_EXCEPTIONS.has(key) || key.startsWith("data-")) return key;
  return key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    // Strip control characters that are illegal in XML 1.0.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
}

export function serializeSvgNode(node: SvgNode): string {
  const attrs = Object.entries(node.attrs)
    .map(([k, v]) => ` ${attrName(k)}="${escapeXml(String(v))}"`)
    .join("");
  const inner = (node.children ?? []).map(serializeSvgNode).join("") + (node.text ? escapeXml(node.text) : "");
  return inner ? `<${node.tag}${attrs}>${inner}</${node.tag}>` : `<${node.tag}${attrs}/>`;
}

/** Visual bounds including stroke width, so thick outlines are not clipped at the edges. */
function visualBounds(shape: Shape, lookup: (id: string) => Shape | undefined): Box {
  const box = shapeBounds(shape, lookup);
  const stroke = "size" in shape ? STROKE_WIDTH[shape.size] : 0;
  // Arrow heads and sticky shadows extend beyond the geometric bounds.
  const extra = shape.type === "arrow" ? 14 + stroke * 2.5 : shape.type === "sticky" ? 24 : stroke;
  return expandBox(box, extra);
}

export function exportToSvg(allShapes: Shape[], options: ExportOptions): SvgExport {
  const padding = options.padding ?? 32;
  const byId = new Map(allShapes.map((s) => [s.id, s]));
  const lookup = (id: string) => byId.get(id);
  const shapes = options.onlyIds ? allShapes.filter((s) => options.onlyIds!.has(s.id)) : allShapes;

  const content = unionBoxes(shapes.map((s) => visualBounds(s, lookup))) ?? { x: 0, y: 0, w: 0, h: 0 };
  const frame = expandBox(content, padding);
  const width = Math.max(1, Math.ceil(frame.w));
  const height = Math.max(1, Math.ceil(frame.h));

  const children: SvgNode[] = [SVG_DEFS];
  if (options.background) {
    children.push({
      tag: "rect",
      attrs: { x: fmt(frame.x), y: fmt(frame.y), width, height, fill: options.background },
    });
  }
  for (const shape of shapes) children.push(renderShape(shape, { measure: options.measure, lookup }));

  const root: SvgNode = {
    tag: "svg",
    attrs: {
      xmlns: "http://www.w3.org/2000/svg",
      width,
      height,
      viewBox: `${fmt(frame.x)} ${fmt(frame.y)} ${width} ${height}`,
    },
    children,
  };
  return { svg: `<?xml version="1.0" encoding="UTF-8"?>\n${serializeSvgNode(root)}`, width, height };
}
