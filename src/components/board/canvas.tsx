"use client";

import { memo, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { HANDLES, resolveArrow, shapeBounds, type Box, type Handle, type Point } from "@/lib/board/geometry";
import { renderShape, SVG_DEFS } from "@/lib/board/render";
import type { Shape } from "@/lib/board/shapes";
import type { Measure } from "@/lib/board/text-layout";
import type { Peer } from "@/lib/collab/presence";
import { handlePosition, type Editor, type EditorSnapshot, type PointerInfo } from "@/lib/editor/editor";
import { RemoteCursors } from "./remote-cursors";
import { TextEditor } from "./text-editor";
import { SvgNodeView } from "./svg-node";

interface CanvasProps {
  editor: Editor;
  snapshot: EditorSnapshot;
  peers: Peer[];
  measure: Measure;
  fontsVersion: number;
  onCursor: (world: Point | null) => void;
}

const HANDLE_CURSORS: Record<Handle, string> = {
  n: "ns-resize",
  s: "ns-resize",
  e: "ew-resize",
  w: "ew-resize",
  ne: "nesw-resize",
  sw: "nesw-resize",
  nw: "nwse-resize",
  se: "nwse-resize",
};

const TOOL_CURSORS: Record<string, string> = {
  select: "default",
  hand: "grab",
  text: "text",
};

export function Canvas({ editor, snapshot, peers, measure, fontsVersion, onCursor }: CanvasProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [hoverCursor, setHoverCursor] = useState<string | null>(null);
  const { state, shapes, byId } = snapshot;
  const { camera } = state;

  // Track the canvas size; fit the board into view the first time it is measured.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let first = true;
    const observer = new ResizeObserver(([entry]) => {
      editor.setViewport(entry.contentRect.width, entry.contentRect.height);
      if (first) {
        first = false;
        editor.zoomToFit();
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [editor]);

  // Wheel needs a non-passive listener to stop the browser from zooming the page.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const scale = e.deltaMode === 1 ? 16 : 1;
      editor.wheel({ x: e.clientX - rect.left, y: e.clientY - rect.top }, e.deltaX * scale, e.deltaY * scale, e.ctrlKey || e.metaKey);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [editor]);

  useEffect(() => {
    const cancel = () => editor.cancelGesture();
    window.addEventListener("blur", cancel);
    return () => window.removeEventListener("blur", cancel);
  }, [editor]);

  const toInfo = (e: ReactPointerEvent): PointerInfo => {
    const rect = ref.current!.getBoundingClientRect();
    return {
      screen: { x: e.clientX - rect.left, y: e.clientY - rect.top },
      pointerId: e.pointerId,
      button: e.button,
      pointerType: e.pointerType,
      shiftKey: e.shiftKey,
      altKey: e.altKey,
      modKey: e.metaKey || e.ctrlKey,
    };
  };

  const onPointerDown = (e: ReactPointerEvent) => {
    if ((e.target as HTMLElement).closest("[data-canvas-ignore]")) return;
    // Suppress the browser's default focus change, which would blur a text editor opened by this press.
    e.preventDefault();
    ref.current?.setPointerCapture(e.pointerId);
    ref.current?.focus({ preventScroll: true });
    editor.pointerDown(toInfo(e));
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    const info = toInfo(e);
    editor.pointerMove(info);
    const world = editor.screenToWorld(info.screen);
    onCursor(world);
    if (e.buttons === 0 && state.tool === "select") {
      const handle = editor.handleAt(world);
      setHoverCursor(handle?.kind === "resize" ? HANDLE_CURSORS[handle.handle] : handle ? "crosshair" : null);
    }
  };

  const onPointerUp = (e: ReactPointerEvent) => {
    editor.pointerUp(toInfo(e));
    if (ref.current?.hasPointerCapture(e.pointerId)) ref.current.releasePointerCapture(e.pointerId);
  };

  const cursor =
    state.busy === "pan" ? "grabbing" : (hoverCursor ?? TOOL_CURSORS[state.tool] ?? "crosshair");
  const lookup = (id: string) => byId.get(id);
  const editingShape = state.editingId ? byId.get(state.editingId) : undefined;
  const gridSize = gridSpacing(camera.z);

  return (
    <div
      ref={ref}
      className="absolute inset-0 touch-none select-none outline-none"
      style={{ cursor }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => editor.cancelGesture()}
      onPointerLeave={() => onCursor(null)}
      onDoubleClick={(e) => {
        const rect = ref.current!.getBoundingClientRect();
        editor.doubleClick({ x: e.clientX - rect.left, y: e.clientY - rect.top });
      }}
      onContextMenu={(e) => e.preventDefault()}
      tabIndex={0}
      role="application"
      aria-label="Whiteboard canvas. Press question mark for keyboard shortcuts."
      aria-roledescription="whiteboard"
      data-testid="canvas"
    >
      <svg className="absolute inset-0 size-full" aria-hidden>
        <defs>
          <pattern
            id="wb-grid"
            width={gridSize}
            height={gridSize}
            x={(camera.x * camera.z) % gridSize}
            y={(camera.y * camera.z) % gridSize}
            patternUnits="userSpaceOnUse"
          >
            <circle cx={1} cy={1} r={1} fill="var(--canvas-dot)" />
          </pattern>
        </defs>
        <SvgNodeView node={SVG_DEFS} />
        <rect width="100%" height="100%" fill="url(#wb-grid)" />
        <g transform={`scale(${camera.z}) translate(${camera.x} ${camera.y})`}>
          {shapes.map((shape) => (
            <ShapeView
              key={shape.id}
              shape={shape}
              measure={measure}
              fontsVersion={fontsVersion}
              hideText={shape.id === state.editingId}
              {...boundShapes(shape, lookup)}
            />
          ))}
          <RemoteSelections peers={peers} lookup={lookup} zoom={camera.z} />
          {state.bindingTargetId && byId.has(state.bindingTargetId) && (
            <Outline box={shapeBounds(byId.get(state.bindingTargetId)!, lookup)} zoom={camera.z} color="var(--selection)" width={3} pad={6} />
          )}
          <SelectionOverlay editor={editor} snapshot={snapshot} />
          {state.marquee && (
            <rect
              x={state.marquee.x}
              y={state.marquee.y}
              width={state.marquee.w}
              height={state.marquee.h}
              fill="var(--selection)"
              fillOpacity={0.08}
              stroke="var(--selection)"
              strokeWidth={1 / camera.z}
            />
          )}
        </g>
      </svg>
      <RemoteCursors peers={peers} camera={camera} />
      {editingShape && <TextEditor editor={editor} shape={editingShape} camera={camera} measure={measure} />}
    </div>
  );
}

/** Dot spacing that stays comfortable at every zoom level. */
function gridSpacing(z: number): number {
  let size = 24 * z;
  while (size < 12) size *= 2;
  return size;
}

function boundShapes(shape: Shape, lookup: (id: string) => Shape | undefined) {
  if (shape.type !== "arrow") return {};
  return {
    startTarget: shape.start.bind ? lookup(shape.start.bind) : undefined,
    endTarget: shape.end.bind ? lookup(shape.end.bind) : undefined,
  };
}

interface ShapeViewProps {
  shape: Shape;
  measure: Measure;
  fontsVersion: number;
  hideText: boolean;
  startTarget?: Shape;
  endTarget?: Shape;
}

/** Memoized per shape: only shapes whose data (or arrow targets) changed re-render. */
const ShapeView = memo(function ShapeView({ shape, measure, hideText, startTarget, endTarget }: ShapeViewProps) {
  const visible = hideText && "text" in shape ? { ...shape, text: "" } : shape;
  const lookup = (id: string) => (id === startTarget?.id ? startTarget : id === endTarget?.id ? endTarget : undefined);
  return <SvgNodeView node={renderShape(visible, { measure, lookup })} />;
});

function Outline({ box, zoom, color, width = 1.5, pad = 0, dashed = false }: { box: Box; zoom: number; color: string; width?: number; pad?: number; dashed?: boolean }) {
  const p = pad / zoom;
  return (
    <rect
      x={box.x - p}
      y={box.y - p}
      width={box.w + p * 2}
      height={box.h + p * 2}
      rx={4 / zoom}
      fill="none"
      stroke={color}
      strokeWidth={width / zoom}
      strokeDasharray={dashed ? `${4 / zoom} ${3 / zoom}` : undefined}
      pointerEvents="none"
    />
  );
}

function SelectionOverlay({ editor, snapshot }: { editor: Editor; snapshot: EditorSnapshot }) {
  const { state, byId } = snapshot;
  const z = state.camera.z;
  const lookup = (id: string) => byId.get(id);
  const selected = state.selectedIds.map((id) => byId.get(id)).filter((s): s is Shape => !!s);
  if (selected.length === 0 || state.editingId) return null;

  if (selected.length === 1 && selected[0].type === "arrow") {
    const { start, end } = resolveArrow(selected[0], lookup);
    return (
      <g pointerEvents="none">
        <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke="var(--selection)" strokeWidth={1 / z} strokeDasharray={`${4 / z} ${3 / z}`} />
        {!snapshot.readOnly &&
          [start, end].map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={5 / z} fill="#fff" stroke="var(--selection)" strokeWidth={1.5 / z} />
          ))}
      </g>
    );
  }

  const bounds = editor.selectionBounds();
  return (
    <g pointerEvents="none">
      {selected.length > 1 && selected.map((s) => <Outline key={s.id} box={shapeBounds(s, lookup)} zoom={z} color="var(--selection)" width={1} />)}
      {bounds && <Outline box={bounds} zoom={z} color="var(--selection)" />}
      {bounds &&
        !snapshot.readOnly &&
        HANDLES.map((handle) => {
          const p = handlePosition(bounds, handle);
          const size = 8 / z;
          return (
            <rect
              key={handle}
              x={p.x - size / 2}
              y={p.y - size / 2}
              width={size}
              height={size}
              rx={2 / z}
              fill="#fff"
              stroke="var(--selection)"
              strokeWidth={1.5 / z}
            />
          );
        })}
    </g>
  );
}

function RemoteSelections({ peers, lookup, zoom }: { peers: Peer[]; lookup: (id: string) => Shape | undefined; zoom: number }) {
  return (
    <g pointerEvents="none">
      {peers.flatMap((peer) =>
        peer.selection.map((id) => {
          const shape = lookup(id);
          return shape ? (
            <Outline key={`${peer.clientId}-${id}`} box={shapeBounds(shape, lookup)} zoom={zoom} color={peer.user.color} width={2} pad={3} dashed />
          ) : null;
        }),
      )}
    </g>
  );
}
