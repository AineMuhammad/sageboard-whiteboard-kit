"use client";

import {
  Circle,
  Hand,
  Maximize2,
  Minus,
  MousePointer2,
  MoveUpRight,
  Pencil,
  Plus,
  Redo2,
  Square,
  StickyNote,
  Type,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import type { Editor, Tool } from "@/lib/editor/editor";
import { modKeyLabel } from "@/lib/platform";

const TOOLS: Array<{ tool: Tool; label: string; key: string; icon: LucideIcon }> = [
  { tool: "select", label: "Select", key: "V", icon: MousePointer2 },
  { tool: "hand", label: "Hand", key: "H", icon: Hand },
  { tool: "sticky", label: "Sticky note", key: "N", icon: StickyNote },
  { tool: "rect", label: "Rectangle", key: "R", icon: Square },
  { tool: "ellipse", label: "Ellipse", key: "O", icon: Circle },
  { tool: "arrow", label: "Arrow", key: "A", icon: MoveUpRight },
  { tool: "pen", label: "Pen", key: "P", icon: Pencil },
  { tool: "text", label: "Text", key: "T", icon: Type },
];

const GROUPS: Tool[][] = [
  ["select", "hand"],
  ["sticky", "rect", "ellipse", "arrow", "pen", "text"],
];

export function Toolbar({ editor, tool }: { editor: Editor; tool: Tool }) {
  return (
    <div
      role="toolbar"
      aria-label="Tools"
      className="panel absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-2xl p-1.5"
    >
      {GROUPS.map((group, g) => (
        <div key={g} className="flex items-center gap-0.5">
          {g > 0 && <span className="mx-1 h-6 w-px bg-line" aria-hidden />}
          {group.map((t) => {
            const { label, key, icon: Icon } = TOOLS.find((x) => x.tool === t)!;
            return (
              <button
                key={t}
                type="button"
                className="icon-btn sm:size-10"
                aria-pressed={tool === t}
                aria-label={`${label} (${key})`}
                data-tip={label}
                data-tip-side="top"
                onClick={() => editor.setTool(t)}
              >
                <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden />
                <span className="pointer-events-none absolute bottom-[3px] right-[5px] hidden text-[8.5px] font-semibold leading-none opacity-55 sm:block" aria-hidden>
                  {key}
                </span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function UndoRedo({ editor, canUndo, canRedo }: { editor: Editor; canUndo: boolean; canRedo: boolean }) {
  const mod = modKeyLabel();
  return (
    <div className="panel absolute bottom-[4.25rem] left-3 z-10 flex items-center gap-0.5 p-1 sm:bottom-3">
      <button type="button" className="icon-btn" onClick={() => editor.undo()} disabled={!canUndo} aria-label="Undo" data-tip={`Undo · ${mod}Z`} data-tip-side="top">
        <Undo2 className="size-[18px]" strokeWidth={1.75} aria-hidden />
      </button>
      <button type="button" className="icon-btn" onClick={() => editor.redo()} disabled={!canRedo} aria-label="Redo" data-tip={`Redo · ${mod}⇧Z`} data-tip-side="top">
        <Redo2 className="size-[18px]" strokeWidth={1.75} aria-hidden />
      </button>
    </div>
  );
}

export function ZoomControls({ editor, zoom, readOnly }: { editor: Editor; zoom: number; readOnly: boolean }) {
  return (
    <div
      className={`panel absolute right-3 z-10 flex items-center gap-0.5 p-1 ${readOnly ? "bottom-3" : "bottom-[4.25rem] sm:bottom-3"}`}
    >
      <button type="button" className="icon-btn" onClick={() => editor.zoomOut()} aria-label="Zoom out" data-tip="Zoom out · −" data-tip-side="top">
        <Minus className="size-4" aria-hidden />
      </button>
      <button
        type="button"
        className="h-9 min-w-14 rounded-[10px] px-1 text-xs font-medium tabular-nums text-ink-muted hover:bg-surface-hover hover:text-ink"
        onClick={() => editor.zoomTo(1)}
        aria-label={`Zoom ${Math.round(zoom * 100)}%. Reset to 100%`}
        data-tip="Reset to 100%"
        data-tip-side="top"
      >
        {Math.round(zoom * 100)}%
      </button>
      <button type="button" className="icon-btn" onClick={() => editor.zoomIn()} aria-label="Zoom in" data-tip="Zoom in · +" data-tip-side="top">
        <Plus className="size-4" aria-hidden />
      </button>
      <button type="button" className="icon-btn" onClick={() => editor.zoomToFit()} aria-label="Zoom to fit" data-tip="Fit to content · ⇧1" data-tip-side="top">
        <Maximize2 className="size-4" aria-hidden />
      </button>
    </div>
  );
}
