import { describe, expect, it } from "vitest";
import { escapeXml, exportToSvg } from "@/lib/board/export";
import type { Shape } from "@/lib/board/shapes";
import { PALETTE } from "@/lib/board/styles";
import { approximateMeasure } from "@/lib/board/text-layout";
import { rect, sticky } from "./helpers";

const measure = approximateMeasure;

function parseViewBox(svg: string) {
  const match = svg.match(/viewBox="([^"]+)"/);
  return match![1].split(" ").map(Number);
}

describe("SVG export", () => {
  const board: Shape[] = [
    rect("r1", { x: 0, y: 0, w: 200, h: 100, text: "Plan", color: "sage", fill: "solid" }),
    { ...sticky("s1", { x: 400, y: 0, text: "Ship it" }) },
    { id: "e1", type: "ellipse", x: 0, y: 300, w: 160, h: 90, z: 3, color: "sky", text: "", fill: "none", size: "s" },
    {
      id: "a1",
      type: "arrow",
      z: 4,
      color: "clay",
      size: "m",
      start: { x: 100, y: 50, bind: "r1" },
      end: { x: 500, y: 100, bind: "s1" },
    },
    { id: "p1", type: "pen", x: 600, y: 300, w: 40, h: 40, z: 5, color: "ink", size: "l", points: [[0, 0], [20, 30], [40, 40]] },
    { id: "t1", type: "text", x: 0, y: 500, w: 300, h: 32, z: 6, color: "ink", size: "m", text: "Notes" },
  ];

  it("produces a standalone, well-formed SVG document", () => {
    const { svg } = exportToSvg(board, { measure });
    expect(svg.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg.match(/<svg/g)).toHaveLength(1);
    expect(svg.trimEnd().endsWith("</svg>")).toBe(true);
    // Never leaks app CSS variables — exported files must render anywhere.
    expect(svg).not.toContain("var(--");
  });

  it("renders every shape type with its palette colors", () => {
    const { svg } = exportToSvg(board, { measure });
    for (const id of ["r1", "s1", "e1", "a1", "p1", "t1"]) expect(svg).toContain(`data-shape-id="${id}"`);
    expect(svg).toContain("<rect");
    expect(svg).toContain("<ellipse");
    expect(svg).toContain(PALETTE.sage.stroke);
    expect(svg).toContain(PALETTE.butter.tint);
    expect(svg).toContain(PALETTE.clay.stroke);
    expect(svg).toContain(">Plan</tspan>");
    expect(svg).toContain(">Ship it</tspan>");
    expect(svg).toContain(">Notes</tspan>");
  });

  it("sizes the canvas to the content plus padding", () => {
    const { svg, width, height } = exportToSvg([rect("r1", { x: 100, y: 50, w: 200, h: 100, size: "s" })], {
      measure,
      padding: 20,
    });
    const [x, y, w, h] = parseViewBox(svg);
    // 2px stroke + 20px padding on every side.
    expect([x, y]).toEqual([78, 28]);
    expect([w, h]).toEqual([244, 144]);
    expect([width, height]).toEqual([244, 144]);
    expect(svg).toContain('width="244" height="144"');
  });

  it("draws a background only when one is requested", () => {
    const withBg = exportToSvg(board, { measure, background: "#FAFAF7" }).svg;
    const transparent = exportToSvg(board, { measure, background: null }).svg;
    expect(withBg).toContain('fill="#FAFAF7"');
    expect(transparent).not.toContain('fill="#FAFAF7"');
  });

  it("can export only a selection while still resolving arrows against the whole board", () => {
    const { svg } = exportToSvg(board, { measure, onlyIds: new Set(["a1"]) });
    expect(svg).toContain('data-shape-id="a1"');
    expect(svg).not.toContain('data-shape-id="r1"');
    expect(svg).not.toContain('data-shape-id="s1"');
  });

  it("escapes text so user content cannot inject markup", () => {
    const evil = rect("r1", { text: `<script>alert("x")</script> & 'quotes'` });
    const { svg } = exportToSvg([evil], { measure });
    expect(svg).not.toContain("<script>");
    expect(svg).toContain("&lt;script&gt;");
    expect(svg).toContain("&amp;");
    expect(escapeXml("a\u0001b")).toBe("ab");
  });

  it("exports an empty board as a valid minimal SVG", () => {
    const { svg, width, height } = exportToSvg([], { measure });
    expect(width).toBeGreaterThan(0);
    expect(height).toBeGreaterThan(0);
    expect(svg).toContain("</svg>");
  });
});
