import { nanoid } from "nanoid";
import type * as Y from "yjs";
import {
  addShapes,
  createUndoManager,
  deleteShapes,
  getTitle,
  maxZ,
  metaMap,
  minZ,
  readShapes,
  setTitle,
  shapesMap,
  compareShapes,
  updateShapes,
} from "../board/doc";
import {
  boxFromPoints,
  HANDLES,
  normalizePen,
  resizeBox,
  resolveArrow,
  shapeBounds,
  shapesInBox,
  topShapeAt,
  unionBoxes,
  type Box,
  type Handle,
  type Point,
} from "../board/geometry";
import {
  hasText,
  isBindable,
  shapeSchema,
  type ArrowShape,
  type ColorName,
  type FillName,
  type Shape,
  type SizeName,
} from "../board/shapes";
import { DEFAULT_STICKY_SIZE } from "../board/styles";
import type { Measure } from "../board/text-layout";
import {
  clampZoom,
  fitCamera,
  nextZoomStep,
  panBy,
  screenToWorld,
  worldToScreen,
  zoomAt,
  type Camera,
} from "./camera";
import { instantiateShapes, parseClipboard, serializeClipboard } from "./clipboard";
import { resizeShapes, textHeight, translateShapes } from "./transform";

export type Tool = "select" | "hand" | "sticky" | "rect" | "ellipse" | "arrow" | "pen" | "text";

export interface StyleDefaults {
  color: ColorName;
  size: SizeName;
  fill: FillName;
}

export interface EditorState {
  tool: Tool;
  selectedIds: string[];
  editingId: string | null;
  camera: Camera;
  /** Marquee rectangle in world coordinates while drag-selecting. */
  marquee: Box | null;
  /** Shape an arrow endpoint would attach to if released now. */
  bindingTargetId: string | null;
  style: StyleDefaults;
  viewport: { w: number; h: number };
  /** True while a gesture is in progress; used for cursor styling. */
  busy: "pan" | "draw" | null;
}

export interface EditorSnapshot {
  shapes: Shape[];
  byId: ReadonlyMap<string, Shape>;
  state: EditorState;
  title: string;
  canUndo: boolean;
  canRedo: boolean;
  readOnly: boolean;
}

export interface PointerInfo {
  /** Position relative to the canvas element, in CSS pixels. */
  screen: Point;
  pointerId: number;
  button: number;
  pointerType: string;
  shiftKey: boolean;
  altKey: boolean;
  /** Ctrl on Windows/Linux, Cmd on macOS. */
  modKey: boolean;
}

type Interaction =
  | { type: "idle" }
  | { type: "pan"; lastScreen: Point }
  | { type: "pinch"; startDistance: number; startCamera: Camera; startMid: Point }
  | { type: "marquee"; origin: Point; base: string[] }
  | { type: "pending-select"; origin: Point; screenOrigin: Point; shapeId: string; additive: boolean }
  | { type: "translate"; origin: Point; initial: Shape[] }
  | { type: "resize"; handle: Handle; origin: Point; box: Box; initial: Shape[] }
  | { type: "create-box"; origin: Point; shapeId: string; screenOrigin: Point }
  | { type: "pen"; shapeId: string; points: Point[] }
  | { type: "arrow"; shapeId: string; screenOrigin: Point }
  | { type: "arrow-endpoint"; shapeId: string; which: "start" | "end" };

const DRAG_THRESHOLD_PX = 4;
const HIT_TOLERANCE_PX = 6;
const HANDLE_HIT_PX = 10;
const DEFAULT_BOX = { w: 180, h: 120 };
const DEFAULT_TEXT_WIDTH = 280;

export interface EditorOptions {
  readOnly: boolean;
  measure: Measure;
  createId?: () => string;
}

/**
 * The whiteboard editor: owns tool state, selection, camera and gestures, and writes every
 * change to the Y.Doc. It has no DOM dependencies, so it can be unit-tested and reused with a
 * different renderer.
 */
export class Editor {
  readonly doc: Y.Doc;
  readonly readOnly: boolean;
  private undoManager: Y.UndoManager | null = null;
  private readonly measure: Measure;
  private readonly createId: () => string;
  private state: EditorState;
  private shapeCache = new Map<string, Shape>();
  private orderedShapes: Shape[] = [];
  private snapshot: EditorSnapshot;
  private listeners = new Set<() => void>();
  private interaction: Interaction = { type: "idle" };
  private pointers = new Map<number, Point>();
  private pasteCount = 0;
  private lastCopied: string | null = null;

  constructor(doc: Y.Doc, options: EditorOptions) {
    this.doc = doc;
    this.readOnly = options.readOnly;
    this.measure = options.measure;
    this.createId = options.createId ?? (() => nanoid(12));
    this.state = {
      tool: "select",
      selectedIds: [],
      editingId: null,
      camera: { x: 0, y: 0, z: 1 },
      marquee: null,
      bindingTargetId: null,
      style: { color: "ink", size: "m", fill: "tint" },
      viewport: { w: 1024, h: 768 },
      busy: null,
    };
    this.reloadAllShapes();
    this.snapshot = this.buildSnapshot();
  }

  /**
   * Starts observing the doc and tracking undo history. Returns a function that stops both.
   * Safe to call again after detaching (React StrictMode mounts effects twice).
   */
  attach(): () => void {
    const shapes = shapesMap(this.doc);
    const meta = metaMap(this.doc);
    const undoManager = createUndoManager(this.doc);
    const onShapes = (events: Y.YEvent<Y.Map<unknown>>[]) => this.applyShapeEvents(events);
    const onChange = () => this.emit();
    shapes.observeDeep(onShapes as never);
    meta.observe(onChange);
    undoManager.on("stack-item-added", onChange);
    undoManager.on("stack-item-popped", onChange);
    undoManager.on("stack-cleared", onChange);
    this.undoManager = undoManager;
    this.reloadAllShapes();
    this.emit();
    return () => {
      shapes.unobserveDeep(onShapes as never);
      meta.unobserve(onChange);
      undoManager.destroy();
      if (this.undoManager === undoManager) this.undoManager = null;
    };
  }

  // ---------------------------------------------------------------- subscription

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): EditorSnapshot => this.snapshot;

  private emit(): void {
    this.snapshot = this.buildSnapshot();
    this.listeners.forEach((l) => l());
  }

  private buildSnapshot(): EditorSnapshot {
    return {
      shapes: this.orderedShapes,
      byId: this.shapeCache,
      state: this.state,
      title: getTitle(this.doc),
      canUndo: !this.readOnly && !!this.undoManager?.canUndo(),
      canRedo: !this.readOnly && !!this.undoManager?.canRedo(),
      readOnly: this.readOnly,
    };
  }

  private setState(patch: Partial<EditorState>): void {
    this.state = { ...this.state, ...patch };
    this.emit();
  }

  private reloadAllShapes(): void {
    this.shapeCache = new Map(readShapes(this.doc).map((s) => [s.id, s]));
    this.orderedShapes = [...this.shapeCache.values()].sort(compareShapes);
  }

  /** Re-parses only the shapes touched by a Yjs change so unchanged shapes keep their identity. */
  private applyShapeEvents(events: Y.YEvent<Y.Map<unknown>>[]): void {
    const touched = new Set<string>();
    const root = shapesMap(this.doc);
    for (const event of events) {
      if (event.target === root) {
        event.changes.keys.forEach((_change, key) => touched.add(key));
      } else {
        const id = (event.target as Y.Map<unknown>).get("id");
        if (typeof id === "string") touched.add(id);
      }
    }
    const next = new Map(this.shapeCache);
    for (const id of touched) {
      const entry = root.get(id);
      const parsed = entry ? shapeSchema.safeParse(entry.toJSON()) : null;
      if (parsed?.success) next.set(id, parsed.data);
      else next.delete(id);
    }
    this.shapeCache = next;
    this.orderedShapes = [...next.values()].sort(compareShapes);

    const selectedIds = this.state.selectedIds.filter((id) => next.has(id));
    const editingId = this.state.editingId && next.has(this.state.editingId) ? this.state.editingId : null;
    this.state = { ...this.state, selectedIds, editingId };
    this.emit();
  }

  lookup = (id: string): Shape | undefined => this.shapeCache.get(id);

  private selectedShapes(): Shape[] {
    return this.state.selectedIds.map((id) => this.shapeCache.get(id)).filter((s): s is Shape => !!s);
  }

  selectionBounds(): Box | null {
    return unionBoxes(this.selectedShapes().map((s) => shapeBounds(s, this.lookup)));
  }

  // ---------------------------------------------------------------- tools, selection, style

  setTool(tool: Tool): void {
    if (this.readOnly && tool !== "select" && tool !== "hand") return;
    this.stopEditing();
    this.setState({ tool, selectedIds: tool === "select" ? this.state.selectedIds : [] });
  }

  select(ids: string[]): void {
    this.setState({ selectedIds: ids.filter((id) => this.shapeCache.has(id)) });
  }

  selectAll(): void {
    this.select(this.orderedShapes.map((s) => s.id));
  }

  clearSelection(): void {
    if (this.state.selectedIds.length) this.setState({ selectedIds: [] });
  }

  /** Applies a style to the selection and remembers it for the next shapes you draw. */
  setStyle(patch: Partial<StyleDefaults>): void {
    this.state = { ...this.state, style: { ...this.state.style, ...patch } };
    if (!this.readOnly && this.state.selectedIds.length) {
      this.newStep();
      const changes = this.selectedShapes().map((shape) => {
        const p: Record<string, unknown> = {};
        if (patch.color) p.color = patch.color;
        if (patch.size && "size" in shape) p.size = patch.size;
        if (patch.fill && (shape.type === "rect" || shape.type === "ellipse")) p.fill = patch.fill;
        if (patch.size && shape.type === "text") p.h = textHeight(shape.text, shape.w, patch.size, this.measure);
        return { id: shape.id, patch: p };
      });
      updateShapes(this.doc, changes);
    }
    this.emit();
  }

  // ---------------------------------------------------------------- document commands

  /** Starts a new undo step: changes until the next call undo together. */
  private newStep(): void {
    this.undoManager?.stopCapturing();
  }

  private mutate(fn: () => void): void {
    if (this.readOnly) return;
    this.newStep();
    fn();
  }

  undo(): void {
    if (this.readOnly) return;
    this.stopEditing();
    this.undoManager?.undo();
  }

  redo(): void {
    if (this.readOnly) return;
    this.stopEditing();
    this.undoManager?.redo();
  }

  deleteSelected(): void {
    const ids = this.state.selectedIds;
    if (!ids.length) return;
    this.mutate(() => deleteShapes(this.doc, ids));
  }

  bringToFront(): void {
    const selected = this.selectedShapes().sort(compareShapes);
    const top = maxZ(this.doc);
    this.mutate(() => updateShapes(this.doc, selected.map((s, i) => ({ id: s.id, patch: { z: top + i + 1 } }))));
  }

  sendToBack(): void {
    const selected = this.selectedShapes().sort(compareShapes);
    const bottom = minZ(this.doc);
    this.mutate(() =>
      updateShapes(this.doc, selected.map((s, i) => ({ id: s.id, patch: { z: bottom - selected.length + i } }))),
    );
  }

  nudge(dx: number, dy: number): void {
    const selected = this.selectedShapes();
    if (!selected.length) return;
    this.mutate(() => updateShapes(this.doc, translateShapes(selected, dx, dy, this.lookup)));
  }

  setTitle(title: string): void {
    this.mutate(() => setTitle(this.doc, title));
  }

  copySelection(): string | null {
    const selected = this.selectedShapes();
    if (!selected.length) return null;
    const text = serializeClipboard(selected, this.lookup);
    this.lastCopied = text;
    this.pasteCount = 0;
    return text;
  }

  cutSelection(): string | null {
    const text = this.copySelection();
    if (text && !this.readOnly) this.deleteSelected();
    return text;
  }

  /** Pastes shapes copied from any board, or turns plain text into a text shape. */
  paste(text: string): void {
    if (this.readOnly || !text) return;
    const shapes = parseClipboard(text);
    if (shapes) {
      this.pasteCount = text === this.lastCopied ? this.pasteCount + 1 : 1;
      this.lastCopied = text;
      const step = 24 * this.pasteCount;
      const pasted = instantiateShapes(shapes, {
        offset: { x: step, y: step },
        baseZ: maxZ(this.doc),
        createId: this.createId,
      });
      this.mutate(() => addShapes(this.doc, pasted));
      this.setState({ tool: "select", selectedIds: pasted.map((s) => s.id) });
      return;
    }
    const center = this.viewportCenter();
    const shape = this.makeTextShape({ x: center.x - DEFAULT_TEXT_WIDTH / 2, y: center.y }, text.slice(0, 10_000));
    this.mutate(() => addShapes(this.doc, [shape]));
    this.setState({ tool: "select", selectedIds: [shape.id] });
  }

  duplicate(): void {
    const text = this.copySelection();
    if (text) this.paste(text);
  }

  // ---------------------------------------------------------------- text editing

  startEditing(id: string): void {
    const shape = this.shapeCache.get(id);
    if (this.readOnly || !shape || !hasText(shape)) return;
    this.newStep();
    this.setState({ editingId: id, selectedIds: [id], tool: "select" });
  }

  setText(id: string, text: string): void {
    const shape = this.shapeCache.get(id);
    if (this.readOnly || !shape || !hasText(shape)) return;
    const patch: Record<string, unknown> = { text: text.slice(0, 10_000) };
    if (shape.type === "text") patch.h = textHeight(text, shape.w, shape.size, this.measure);
    updateShapes(this.doc, [{ id, patch }]);
  }

  /** Ends text editing; text shapes left empty are removed. */
  stopEditing(): void {
    const id = this.state.editingId;
    if (!id) return;
    const shape = this.shapeCache.get(id);
    this.state = { ...this.state, editingId: null };
    if (shape?.type === "text" && !shape.text.trim()) deleteShapes(this.doc, [id]);
    this.newStep();
    this.emit();
  }

  // ---------------------------------------------------------------- camera

  setViewport(w: number, h: number): void {
    if (w === this.state.viewport.w && h === this.state.viewport.h) return;
    this.setState({ viewport: { w, h } });
  }

  setCamera(camera: Camera): void {
    this.setState({ camera: { ...camera, z: clampZoom(camera.z) } });
  }

  screenToWorld(p: Point): Point {
    return screenToWorld(p, this.state.camera);
  }

  worldToScreen(p: Point): Point {
    return worldToScreen(p, this.state.camera);
  }

  private viewportCenter(): Point {
    return this.screenToWorld({ x: this.state.viewport.w / 2, y: this.state.viewport.h / 2 });
  }

  zoomIn(): void {
    this.zoomTo(nextZoomStep(this.state.camera.z, 1));
  }

  zoomOut(): void {
    this.zoomTo(nextZoomStep(this.state.camera.z, -1));
  }

  zoomTo(z: number): void {
    const center = { x: this.state.viewport.w / 2, y: this.state.viewport.h / 2 };
    this.setCamera(zoomAt(this.state.camera, center, z));
  }

  zoomToFit(): void {
    const content = unionBoxes(this.orderedShapes.map((s) => shapeBounds(s, this.lookup)));
    if (!content) return this.setCamera({ x: this.state.viewport.w / 2, y: this.state.viewport.h / 2, z: 1 });
    // Tighter padding on phones so content stays legible.
    const padding = Math.min(64, this.state.viewport.w * 0.06);
    this.setCamera(fitCamera(content, this.state.viewport, padding));
  }

  centerOn(world: Point): void {
    const { camera, viewport } = this.state;
    this.setCamera({ ...camera, x: viewport.w / 2 / camera.z - world.x, y: viewport.h / 2 / camera.z - world.y });
  }

  wheel(screen: Point, deltaX: number, deltaY: number, zoomGesture: boolean): void {
    if (zoomGesture) {
      const factor = Math.exp(-deltaY * 0.01);
      this.setCamera(zoomAt(this.state.camera, screen, this.state.camera.z * factor));
    } else {
      this.setCamera(panBy(this.state.camera, -deltaX, -deltaY));
    }
  }

  // ---------------------------------------------------------------- pointer gestures

  pointerDown(info: PointerInfo): void {
    this.pointers.set(info.pointerId, info.screen);
    if (this.pointers.size === 2) return this.beginPinch();
    if (this.pointers.size > 2) return;

    if (this.state.editingId) this.stopEditing();
    const world = this.screenToWorld(info.screen);
    const { tool } = this.state;

    const wantsPan =
      info.button === 1 ||
      tool === "hand" ||
      (tool === "select" && info.pointerType === "touch" && !this.hitAnything(world));
    if (wantsPan) {
      this.interaction = { type: "pan", lastScreen: info.screen };
      this.setState({ busy: "pan" });
      return;
    }
    if (info.button !== 0) return;

    if (tool === "select") return this.selectDown(info, world);
    if (this.readOnly) return;
    this.newStep();

    switch (tool) {
      case "sticky":
      case "rect":
      case "ellipse":
        return this.beginCreateBox(tool, world, info.screen);
      case "text":
        return this.createTextAt(world);
      case "pen":
        return this.beginPen(world);
      case "arrow":
        return this.beginArrow(world, info.screen);
    }
  }

  pointerMove(info: PointerInfo): void {
    if (!this.pointers.has(info.pointerId)) return;
    this.pointers.set(info.pointerId, info.screen);
    const it = this.interaction;
    const world = this.screenToWorld(info.screen);

    switch (it.type) {
      case "pan": {
        const dx = info.screen.x - it.lastScreen.x;
        const dy = info.screen.y - it.lastScreen.y;
        this.interaction = { ...it, lastScreen: info.screen };
        return this.setCamera(panBy(this.state.camera, dx, dy));
      }
      case "pinch":
        return this.updatePinch(it);
      case "pending-select": {
        if (distance(info.screen, it.screenOrigin) < DRAG_THRESHOLD_PX) return;
        if (this.readOnly) {
          this.interaction = { type: "idle" };
          return;
        }
        this.newStep();
        this.interaction = { type: "translate", origin: it.origin, initial: this.selectedShapes() };
        return this.pointerMove(info);
      }
      case "translate": {
        const changes = translateShapes(it.initial, world.x - it.origin.x, world.y - it.origin.y, this.lookup);
        return updateShapes(this.doc, changes);
      }
      case "resize": {
        const next = resizeBox(it.box, it.handle, world.x - it.origin.x, world.y - it.origin.y, info.shiftKey);
        return updateShapes(this.doc, resizeShapes(it.initial, it.box, next, this.measure, this.lookup));
      }
      case "marquee": {
        const marquee = boxFromPoints(it.origin, world);
        const hits = shapesInBox(this.orderedShapes, marquee, this.lookup).map((s) => s.id);
        const selectedIds = [...new Set([...it.base, ...hits])];
        return this.setState({ marquee, selectedIds });
      }
      case "create-box": {
        if (distance(info.screen, it.screenOrigin) < DRAG_THRESHOLD_PX) return;
        const shape = this.shapeCache.get(it.shapeId);
        if (!shape || shape.type === "arrow") return;
        let box = boxFromPoints(it.origin, world);
        if (info.shiftKey || shape.type === "sticky") {
          const side = Math.max(box.w, box.h);
          box = {
            x: world.x < it.origin.x ? it.origin.x - side : it.origin.x,
            y: world.y < it.origin.y ? it.origin.y - side : it.origin.y,
            w: side,
            h: side,
          };
        }
        return updateShapes(this.doc, [{ id: it.shapeId, patch: { ...box, w: Math.max(8, box.w), h: Math.max(8, box.h) } }]);
      }
      case "pen": {
        const last = it.points[it.points.length - 1];
        if (distance(this.worldToScreen(last), info.screen) < 2) return;
        it.points.push(world);
        return updateShapes(this.doc, [{ id: it.shapeId, patch: normalizePen(it.points) }]);
      }
      case "arrow":
      case "arrow-endpoint": {
        const which = it.type === "arrow" ? "end" : it.which;
        return this.dragArrowEndpoint(it.shapeId, which, world);
      }
    }
  }

  pointerUp(info: PointerInfo): void {
    this.pointers.delete(info.pointerId);
    const it = this.interaction;
    if (it.type === "pinch") {
      // Lifting one finger of a pinch ends the gesture; the other finger does nothing more.
      this.interaction = { type: "idle" };
      return;
    }
    this.interaction = { type: "idle" };

    switch (it.type) {
      case "pending-select":
        if (!it.additive) this.setState({ selectedIds: [it.shapeId] });
        break;
      case "create-box": {
        const shape = this.shapeCache.get(it.shapeId);
        if (shape && distance(info.screen, it.screenOrigin) < DRAG_THRESHOLD_PX && shape.type !== "arrow") {
          const size = shape.type === "sticky" ? { w: DEFAULT_STICKY_SIZE, h: DEFAULT_STICKY_SIZE } : DEFAULT_BOX;
          updateShapes(this.doc, [
            { id: shape.id, patch: { x: it.origin.x - size.w / 2, y: it.origin.y - size.h / 2, ...size } },
          ]);
        }
        this.setState({ tool: "select", selectedIds: [it.shapeId] });
        if (shape?.type === "sticky") this.startEditing(it.shapeId);
        break;
      }
      case "arrow": {
        const arrow = this.shapeCache.get(it.shapeId);
        const tooShort = distance(info.screen, it.screenOrigin) < DRAG_THRESHOLD_PX;
        if (arrow && tooShort) deleteShapes(this.doc, [it.shapeId]);
        this.setState({ tool: "select", selectedIds: tooShort ? [] : [it.shapeId], bindingTargetId: null });
        break;
      }
      case "arrow-endpoint":
        this.setState({ bindingTargetId: null });
        break;
      case "pen":
        this.setState({ busy: null });
        break;
      case "marquee":
        this.setState({ marquee: null });
        break;
      case "pan":
        this.setState({ busy: null });
        break;
    }
  }

  /** Called when the pointer is lost (e.g. the window blurs) to end gestures cleanly. */
  cancelGesture(): void {
    this.pointers.clear();
    this.interaction = { type: "idle" };
    this.setState({ marquee: null, bindingTargetId: null, busy: null });
  }

  doubleClick(screen: Point): void {
    if (this.readOnly) return;
    const world = this.screenToWorld(screen);
    const hit = this.shapeAt(world);
    if (hit && hasText(hit)) return this.startEditing(hit.id);
    if (!hit && this.state.tool === "select") this.createTextAt(world);
  }

  private hitAnything(world: Point): boolean {
    return this.shapeAt(world) !== null || this.handleAt(world) !== null;
  }

  private shapeAt(world: Point): Shape | null {
    return topShapeAt(this.orderedShapes, world, HIT_TOLERANCE_PX / this.state.camera.z, this.lookup);
  }

  /** Returns the selection handle (or arrow endpoint) under a world point. */
  handleAt(world: Point): { kind: "resize"; handle: Handle } | { kind: "endpoint"; which: "start" | "end" } | null {
    if (this.readOnly) return null;
    const selected = this.selectedShapes();
    const reach = HANDLE_HIT_PX / this.state.camera.z;
    if (selected.length === 1 && selected[0].type === "arrow") {
      const { start, end } = resolveArrow(selected[0], this.lookup);
      if (distance(world, end) <= reach) return { kind: "endpoint", which: "end" };
      if (distance(world, start) <= reach) return { kind: "endpoint", which: "start" };
      return null;
    }
    const box = this.selectionBounds();
    if (!box) return null;
    for (const handle of HANDLES) {
      if (distance(world, handlePosition(box, handle)) <= reach) return { kind: "resize", handle };
    }
    return null;
  }

  private selectDown(info: PointerInfo, world: Point): void {
    const handle = this.handleAt(world);
    if (handle) {
      this.newStep();
      if (handle.kind === "endpoint") {
        this.interaction = { type: "arrow-endpoint", shapeId: this.state.selectedIds[0], which: handle.which };
      } else {
        this.interaction = {
          type: "resize",
          handle: handle.handle,
          origin: world,
          box: this.selectionBounds()!,
          initial: this.selectedShapes(),
        };
      }
      return;
    }

    const hit = this.shapeAt(world);
    const additive = info.shiftKey || info.modKey;
    if (!hit) {
      this.interaction = { type: "marquee", origin: world, base: additive ? this.state.selectedIds : [] };
      this.setState({ selectedIds: this.interaction.base, marquee: { ...world, w: 0, h: 0 } });
      return;
    }

    const isSelected = this.state.selectedIds.includes(hit.id);
    if (additive) {
      const selectedIds = isSelected
        ? this.state.selectedIds.filter((id) => id !== hit.id)
        : [...this.state.selectedIds, hit.id];
      this.setState({ selectedIds });
    } else if (!isSelected) {
      this.setState({ selectedIds: [hit.id] });
    }
    // Clicking an already-selected shape keeps the group selected for dragging; a plain click
    // without dragging narrows the selection to that shape on pointer up.
    this.interaction = {
      type: "pending-select",
      origin: world,
      screenOrigin: info.screen,
      shapeId: hit.id,
      additive: additive || !isSelected,
    };
  }

  private beginCreateBox(tool: "sticky" | "rect" | "ellipse", world: Point, screen: Point): void {
    const { color, size, fill } = this.state.style;
    const base = { id: this.createId(), z: maxZ(this.doc) + 1, x: world.x, y: world.y, w: 8, h: 8 };
    const shape: Shape =
      tool === "sticky"
        ? { ...base, type: "sticky", text: "", color: color === "ink" ? "butter" : color }
        : { ...base, type: tool, text: "", color, size, fill };
    addShapes(this.doc, [shape]);
    this.interaction = { type: "create-box", origin: world, shapeId: shape.id, screenOrigin: screen };
  }

  private makeTextShape(at: Point, text: string): Shape {
    const { color, size } = this.state.style;
    return {
      id: this.createId(),
      type: "text",
      z: maxZ(this.doc) + 1,
      x: at.x,
      y: at.y,
      w: DEFAULT_TEXT_WIDTH,
      h: textHeight(text, DEFAULT_TEXT_WIDTH, size, this.measure),
      text,
      color,
      size,
    };
  }

  private createTextAt(world: Point): void {
    if (this.readOnly) return;
    this.newStep();
    const shape = this.makeTextShape({ x: world.x, y: world.y - 16 }, "");
    addShapes(this.doc, [shape]);
    this.startEditing(shape.id);
  }

  private beginPen(world: Point): void {
    const { color, size } = this.state.style;
    const shape: Shape = { id: this.createId(), type: "pen", z: maxZ(this.doc) + 1, color, size, ...normalizePen([world]) };
    addShapes(this.doc, [shape]);
    this.interaction = { type: "pen", shapeId: shape.id, points: [world] };
    this.setState({ busy: "draw" });
  }

  private beginArrow(world: Point, screen: Point): void {
    const { color, size } = this.state.style;
    const target = this.bindingTargetAt(world, null);
    const shape: ArrowShape = {
      id: this.createId(),
      type: "arrow",
      z: maxZ(this.doc) + 1,
      color,
      size,
      start: { x: world.x, y: world.y, bind: target?.id ?? null },
      end: { x: world.x, y: world.y, bind: null },
    };
    addShapes(this.doc, [shape]);
    this.interaction = { type: "arrow", shapeId: shape.id, screenOrigin: screen };
  }

  private dragArrowEndpoint(arrowId: string, which: "start" | "end", world: Point): void {
    const arrow = this.shapeCache.get(arrowId);
    if (!arrow || arrow.type !== "arrow") return;
    const other = which === "start" ? arrow.end : arrow.start;
    const target = this.bindingTargetAt(world, arrowId);
    // An arrow cannot start and end on the same shape.
    const bind = target && target.id !== other.bind ? target.id : null;
    updateShapes(this.doc, [{ id: arrowId, patch: { [which]: { x: world.x, y: world.y, bind } } }]);
    if (bind !== this.state.bindingTargetId) this.setState({ bindingTargetId: bind });
  }

  private bindingTargetAt(world: Point, excludeId: string | null): Shape | null {
    return topShapeAt(this.orderedShapes, world, 0, this.lookup, (s) => isBindable(s) && s.id !== excludeId);
  }

  private beginPinch(): void {
    // A second finger turns the gesture into a pinch; discard any shape the first finger started.
    const it = this.interaction;
    if (it.type === "pen" || it.type === "create-box" || it.type === "arrow") deleteShapes(this.doc, [it.shapeId]);
    const [a, b] = [...this.pointers.values()];
    this.interaction = {
      type: "pinch",
      startDistance: Math.max(1, distance(a, b)),
      startCamera: this.state.camera,
      startMid: midpoint(a, b),
    };
    this.setState({ marquee: null });
  }

  private updatePinch(it: Extract<Interaction, { type: "pinch" }>): void {
    const [a, b] = [...this.pointers.values()];
    if (!a || !b) return;
    const mid = midpoint(a, b);
    const zoomed = zoomAt(it.startCamera, it.startMid, (it.startCamera.z * distance(a, b)) / it.startDistance);
    this.setCamera(panBy(zoomed, mid.x - it.startMid.x, mid.y - it.startMid.y));
  }
}

export function handlePosition(box: Box, handle: Handle): Point {
  const x = handle.includes("w") ? box.x : handle.includes("e") ? box.x + box.w : box.x + box.w / 2;
  const y = handle.includes("n") ? box.y : handle.includes("s") ? box.y + box.h : box.y + box.h / 2;
  return { x, y };
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}
