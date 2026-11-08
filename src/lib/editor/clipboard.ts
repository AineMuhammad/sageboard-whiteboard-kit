import { z } from "zod";
import { resolveArrow } from "../board/geometry";
import { shapeSchema, type Shape, type ShapeLookup } from "../board/shapes";

const CLIPBOARD_KIND = "whiteboard-kit/shapes";

const payloadSchema = z.object({
  kind: z.literal(CLIPBOARD_KIND),
  version: z.literal(1),
  shapes: z.array(shapeSchema).max(5_000),
});

export type ClipboardPayload = z.infer<typeof payloadSchema>;

/**
 * Serializes shapes for the system clipboard. Arrows attached to shapes outside the copied set
 * are detached at their drawn position so they paste where they appeared.
 */
export function serializeClipboard(shapes: Shape[], lookup: ShapeLookup): string {
  const ids = new Set(shapes.map((s) => s.id));
  const copied = shapes.map((shape) => {
    if (shape.type !== "arrow") return shape;
    const { start, end } = resolveArrow(shape, lookup);
    return {
      ...shape,
      start: shape.start.bind && ids.has(shape.start.bind) ? shape.start : { ...start, bind: null },
      end: shape.end.bind && ids.has(shape.end.bind) ? shape.end : { ...end, bind: null },
    };
  });
  const payload: ClipboardPayload = { kind: CLIPBOARD_KIND, version: 1, shapes: copied };
  return JSON.stringify(payload);
}

/** Returns null for anything that is not a valid payload — pasted text is untrusted input. */
export function parseClipboard(text: string): Shape[] | null {
  try {
    const result = payloadSchema.safeParse(JSON.parse(text));
    return result.success ? result.data.shapes : null;
  } catch {
    return null;
  }
}

/**
 * Prepares pasted shapes: fresh ids, offset position, z-order above `baseZ`, and arrow bindings
 * remapped to the new copies.
 */
export function instantiateShapes(
  shapes: Shape[],
  options: { offset: { x: number; y: number }; baseZ: number; createId: () => string },
): Shape[] {
  const idMap = new Map(shapes.map((s) => [s.id, options.createId()]));
  const { x: dx, y: dy } = options.offset;
  const ordered = [...shapes].sort((a, b) => a.z - b.z);
  return ordered.map((shape, index) => {
    const id = idMap.get(shape.id)!;
    const z = options.baseZ + index + 1;
    if (shape.type !== "arrow") return { ...shape, id, z, x: shape.x + dx, y: shape.y + dy };
    const remap = (e: Shape & { type: "arrow" }, key: "start" | "end") => {
      const endpoint = e[key];
      const bind = endpoint.bind ? (idMap.get(endpoint.bind) ?? null) : null;
      return { x: endpoint.x + dx, y: endpoint.y + dy, bind };
    };
    return { ...shape, id, z, start: remap(shape, "start"), end: remap(shape, "end") };
  });
}
