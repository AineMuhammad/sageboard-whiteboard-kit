import * as Y from "yjs";
import { resolveArrow } from "./geometry";
import { shapeSchema, type ArrowShape, type Shape } from "./shapes";

/**
 * Y.Doc layout
 *   shapes: Y.Map<id, Y.Map<field, value>>  — one nested map per shape, so concurrent edits to
 *                                              different fields of the same shape both survive.
 *   meta:   Y.Map<"title", string>
 */
const SHAPES_KEY = "shapes";
const META_KEY = "meta";
export const DEFAULT_TITLE = "Untitled board";
export const MAX_TITLE_LENGTH = 120;

/** Transactions with this origin are tracked by the local user's undo manager. */
export const LOCAL_ORIGIN = Symbol("local-user");

type ShapeMap = Y.Map<unknown>;

export function shapesMap(doc: Y.Doc): Y.Map<ShapeMap> {
  return doc.getMap<ShapeMap>(SHAPES_KEY);
}

export function metaMap(doc: Y.Doc): Y.Map<unknown> {
  return doc.getMap(META_KEY);
}

/** Paint order: lowest z first; ties broken by id so every client agrees. */
export function compareShapes(a: Shape, b: Shape): number {
  return a.z - b.z || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** Reads every valid shape. Malformed remote data is skipped rather than crashing the canvas. */
export function readShapes(doc: Y.Doc): Shape[] {
  const shapes: Shape[] = [];
  shapesMap(doc).forEach((value) => {
    const parsed = shapeSchema.safeParse(value.toJSON());
    if (parsed.success) shapes.push(parsed.data);
  });
  return shapes.sort(compareShapes);
}

export function readShape(doc: Y.Doc, id: string): Shape | undefined {
  const value = shapesMap(doc).get(id);
  if (!value) return undefined;
  const parsed = shapeSchema.safeParse(value.toJSON());
  return parsed.success ? parsed.data : undefined;
}

export function transact(doc: Y.Doc, fn: () => void, origin: unknown = LOCAL_ORIGIN): void {
  doc.transact(fn, origin);
}

export function addShapes(doc: Y.Doc, shapes: Shape[], origin: unknown = LOCAL_ORIGIN): void {
  transact(
    doc,
    () => {
      const map = shapesMap(doc);
      for (const shape of shapes) {
        const entry = new Y.Map<unknown>();
        for (const [key, value] of Object.entries(shape)) entry.set(key, value);
        map.set(shape.id, entry);
      }
    },
    origin,
  );
}

export type ShapePatch = Partial<Omit<Shape, "id" | "type">> & Record<string, unknown>;

/** Writes only fields that actually changed, keeping updates small and merges precise. */
export function updateShapes(
  doc: Y.Doc,
  patches: Array<{ id: string; patch: ShapePatch }>,
  origin: unknown = LOCAL_ORIGIN,
): void {
  transact(
    doc,
    () => {
      const map = shapesMap(doc);
      for (const { id, patch } of patches) {
        const entry = map.get(id);
        if (!entry) continue;
        for (const [key, value] of Object.entries(patch)) {
          if (key === "id" || key === "type" || value === undefined) continue;
          if (!sameValue(entry.get(key), value)) entry.set(key, value);
        }
      }
    },
    origin,
  );
}

/** Deletes shapes; arrows attached to them are detached and keep their last drawn position. */
export function deleteShapes(doc: Y.Doc, ids: Iterable<string>, origin: unknown = LOCAL_ORIGIN): void {
  const doomed = new Set(ids);
  if (doomed.size === 0) return;
  const all = readShapes(doc);
  const byId = new Map(all.map((s) => [s.id, s]));
  const lookup = (id: string) => byId.get(id);

  transact(
    doc,
    () => {
      const map = shapesMap(doc);
      for (const shape of all) {
        if (shape.type !== "arrow" || doomed.has(shape.id)) continue;
        const detached = detachArrow(shape, doomed, lookup);
        if (detached) {
          const entry = map.get(shape.id);
          entry?.set("start", detached.start);
          entry?.set("end", detached.end);
        }
      }
      for (const id of doomed) map.delete(id);
    },
    origin,
  );
}

function detachArrow(
  arrow: ArrowShape,
  removed: Set<string>,
  lookup: (id: string) => Shape | undefined,
): Pick<ArrowShape, "start" | "end"> | null {
  const startGone = arrow.start.bind !== null && removed.has(arrow.start.bind);
  const endGone = arrow.end.bind !== null && removed.has(arrow.end.bind);
  if (!startGone && !endGone) return null;
  const { start, end } = resolveArrow(arrow, lookup);
  return {
    start: startGone ? { ...start, bind: null } : arrow.start,
    end: endGone ? { ...end, bind: null } : arrow.end,
  };
}

export function maxZ(doc: Y.Doc): number {
  let max = 0;
  shapesMap(doc).forEach((entry) => {
    const z = entry.get("z");
    if (typeof z === "number" && z > max) max = z;
  });
  return max;
}

export function minZ(doc: Y.Doc): number {
  let min = 0;
  shapesMap(doc).forEach((entry) => {
    const z = entry.get("z");
    if (typeof z === "number" && z < min) min = z;
  });
  return min;
}

export function getTitle(doc: Y.Doc): string {
  const title = metaMap(doc).get("title");
  return typeof title === "string" && title.trim() ? title : DEFAULT_TITLE;
}

export function setTitle(doc: Y.Doc, title: string, origin: unknown = LOCAL_ORIGIN): void {
  const clean = title.trim().slice(0, MAX_TITLE_LENGTH) || DEFAULT_TITLE;
  transact(doc, () => metaMap(doc).set("title", clean), origin);
}

/** Creates a per-user undo manager: it only ever reverts this client's own changes. */
export function createUndoManager(doc: Y.Doc): Y.UndoManager {
  return new Y.UndoManager([shapesMap(doc), metaMap(doc)], {
    trackedOrigins: new Set([LOCAL_ORIGIN]),
    // Grouping is controlled explicitly with stopCapturing() at the start of each gesture.
    captureTimeout: Number.MAX_SAFE_INTEGER,
  });
}

function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}
