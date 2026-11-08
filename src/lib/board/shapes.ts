import { z } from "zod";

export const COLOR_NAMES = [
  "ink",
  "sage",
  "olive",
  "clay",
  "butter",
  "sky",
  "lavender",
  "rose",
] as const;
export type ColorName = (typeof COLOR_NAMES)[number];

export const SIZE_NAMES = ["s", "m", "l"] as const;
export type SizeName = (typeof SIZE_NAMES)[number];

export const FILL_NAMES = ["none", "tint", "solid"] as const;
export type FillName = (typeof FILL_NAMES)[number];

const MAX_COORD = 1_000_000;
const coord = z.number().finite().min(-MAX_COORD).max(MAX_COORD);
const extent = z.number().finite().positive().max(MAX_COORD);
const shapeId = z.string().min(1).max(64);
const text = z.string().max(10_000);

const base = {
  id: shapeId,
  z: z.number().finite(),
  color: z.enum(COLOR_NAMES),
};

const boxed = { ...base, x: coord, y: coord, w: extent, h: extent };

export const stickySchema = z.object({
  ...boxed,
  type: z.literal("sticky"),
  text,
});

export const rectSchema = z.object({
  ...boxed,
  type: z.literal("rect"),
  text,
  fill: z.enum(FILL_NAMES),
  size: z.enum(SIZE_NAMES),
});

export const ellipseSchema = z.object({
  ...boxed,
  type: z.literal("ellipse"),
  text,
  fill: z.enum(FILL_NAMES),
  size: z.enum(SIZE_NAMES),
});

export const textSchema = z.object({
  ...boxed,
  type: z.literal("text"),
  text,
  size: z.enum(SIZE_NAMES),
});

/** Points are relative to (x, y) and always lie inside the w × h box. */
export const penSchema = z.object({
  ...boxed,
  type: z.literal("pen"),
  points: z.array(z.tuple([coord, coord])).min(1).max(20_000),
  size: z.enum(SIZE_NAMES),
});

/** A free endpoint uses x/y; a bound endpoint follows the shape it is attached to. */
export const arrowEndpointSchema = z.object({
  x: coord,
  y: coord,
  bind: shapeId.nullable(),
});

export const arrowSchema = z.object({
  ...base,
  type: z.literal("arrow"),
  start: arrowEndpointSchema,
  end: arrowEndpointSchema,
  size: z.enum(SIZE_NAMES),
});

export const shapeSchema = z.discriminatedUnion("type", [
  stickySchema,
  rectSchema,
  ellipseSchema,
  textSchema,
  penSchema,
  arrowSchema,
]);

export type StickyShape = z.infer<typeof stickySchema>;
export type RectShape = z.infer<typeof rectSchema>;
export type EllipseShape = z.infer<typeof ellipseSchema>;
export type TextShape = z.infer<typeof textSchema>;
export type PenShape = z.infer<typeof penSchema>;
export type ArrowShape = z.infer<typeof arrowSchema>;
export type ArrowEndpoint = z.infer<typeof arrowEndpointSchema>;
export type Shape = z.infer<typeof shapeSchema>;
export type ShapeType = Shape["type"];
export type BoxedShape = Exclude<Shape, ArrowShape>;

/** Shapes an arrow can attach to. Pens and other arrows are excluded on purpose. */
export function isBindable(shape: Shape): shape is StickyShape | RectShape | EllipseShape | TextShape {
  return (
    shape.type === "sticky" || shape.type === "rect" || shape.type === "ellipse" || shape.type === "text"
  );
}

export function hasText(shape: Shape): shape is StickyShape | RectShape | EllipseShape | TextShape {
  return isBindable(shape);
}

export type ShapeLookup = (id: string) => Shape | undefined;
