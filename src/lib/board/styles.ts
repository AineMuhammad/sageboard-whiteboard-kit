import type { ColorName, SizeName } from "./shapes";

/**
 * Shape colors are literal hex values (not CSS variables) because exported SVG/PNG files must
 * render identically outside the app. Rebrand the canvas palette here; rebrand the UI chrome in
 * src/app/globals.css.
 */
export interface ShapeColor {
  label: string;
  /** Outlines, arrows, pen strokes and text. */
  stroke: string;
  /** Light fill for "tint" shapes and sticky notes. */
  tint: string;
  /** Text drawn on top of a solid fill. */
  onSolid: string;
}

export const PALETTE: Record<ColorName, ShapeColor> = {
  ink: { label: "Ink", stroke: "#26302A", tint: "#E7EAE4", onSolid: "#FFFFFF" },
  sage: { label: "Sage", stroke: "#577B5E", tint: "#DCE8D6", onSolid: "#FFFFFF" },
  olive: { label: "Olive", stroke: "#6E7340", tint: "#E9EBCF", onSolid: "#FFFFFF" },
  clay: { label: "Clay", stroke: "#A85A3A", tint: "#F5DFD2", onSolid: "#FFFFFF" },
  butter: { label: "Butter", stroke: "#87691A", tint: "#F6EBBF", onSolid: "#FFFFFF" },
  sky: { label: "Sky", stroke: "#44739C", tint: "#D9E6F1", onSolid: "#FFFFFF" },
  lavender: { label: "Lavender", stroke: "#7A68A8", tint: "#E5E0F1", onSolid: "#FFFFFF" },
  rose: { label: "Rose", stroke: "#B0556A", tint: "#F4DAE0", onSolid: "#FFFFFF" },
};

/** Text on sticky notes and tinted shapes stays dark for contrast. */
export const INK_TEXT = "#26302A";

export const STROKE_WIDTH: Record<SizeName, number> = { s: 2, m: 3.5, l: 6 };
export const FONT_SIZE: Record<SizeName, number> = { s: 16, m: 24, l: 40 };

export const FONT_FAMILY =
  "Geist, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

export const DEFAULT_STICKY_SIZE = 200;
export const STICKY_PADDING = 16;
export const SHAPE_TEXT_PADDING = 12;
export const LINE_HEIGHT = 1.3;
