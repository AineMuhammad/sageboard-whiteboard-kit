"use client";

import { BringToFront, Copy, SendToBack, Trash2 } from "lucide-react";
import { COLOR_NAMES, FILL_NAMES, SIZE_NAMES, type FillName, type Shape, type SizeName } from "@/lib/board/shapes";
import { PALETTE } from "@/lib/board/styles";
import type { Editor, EditorSnapshot, Tool } from "@/lib/editor/editor";

const FILL_LABELS: Record<FillName, string> = { none: "No fill", tint: "Soft fill", solid: "Solid fill" };
const SIZE_LABELS: Record<SizeName, string> = { s: "Small", m: "Medium", l: "Large" };
const DRAWING_TOOLS: Tool[] = ["sticky", "rect", "ellipse", "arrow", "pen", "text"];

/** Style controls for the selection, or for the next shape when a drawing tool is active. */
export function StylePanel({ editor, snapshot }: { editor: Editor; snapshot: EditorSnapshot }) {
  const { state, byId } = snapshot;
  const selected = state.selectedIds.map((id) => byId.get(id)).filter((s): s is Shape => !!s);
  const drawing = DRAWING_TOOLS.includes(state.tool);
  if (state.editingId || (selected.length === 0 && !drawing)) return null;

  const types = new Set<string>(selected.length ? selected.map((s) => s.type) : [state.tool]);
  const showFill = types.has("rect") || types.has("ellipse");
  const showSize = ["rect", "ellipse", "arrow", "pen", "text"].some((t) => types.has(t));
  const first = selected[0];
  const color = first?.color ?? state.style.color;
  const fill = first && "fill" in first ? first.fill : state.style.fill;
  const size = first && "size" in first ? first.size : state.style.size;
  // Sticky notes are painted with the light tint, everything else with the stroke color.
  const stickyOnly = types.size === 1 && types.has("sticky");

  return (
    <div
      className="panel animate-pop absolute inset-x-3 top-[4.25rem] z-10 flex flex-wrap items-center gap-x-4 gap-y-2 p-2.5 sm:inset-x-auto sm:left-3 sm:top-1/2 sm:w-[172px] sm:-translate-y-1/2 sm:flex-col sm:items-stretch sm:gap-4 sm:p-3.5"
      aria-label="Style"
      role="group"
      data-testid="style-panel"
    >
      <fieldset>
        <legend className="mb-2 hidden text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-subtle sm:block">Color</legend>
        <div className="flex flex-wrap gap-0.5 sm:grid sm:grid-cols-4 sm:gap-1" role="radiogroup" aria-label="Color">
          {COLOR_NAMES.map((name) => (
            <button
              key={name}
              type="button"
              role="radio"
              aria-checked={color === name}
              aria-label={PALETTE[name].label}
              onClick={() => editor.setStyle({ color: name })}
              data-tip={PALETTE[name].label}
              className="group flex size-7 items-center justify-center rounded-full transition sm:size-8"
            >
              <span
                className="size-5 rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/0.08)] ring-offset-2 ring-offset-surface transition group-hover:scale-110 group-aria-checked:ring-2 group-aria-checked:ring-[var(--ring-color)] sm:size-[22px]"
                style={
                  {
                    background: stickyOnly ? PALETTE[name].tint : PALETTE[name].stroke,
                    boxShadow: stickyOnly ? `inset 0 0 0 1.5px ${PALETTE[name].stroke}66` : undefined,
                    "--ring-color": PALETTE[name].stroke,
                  } as React.CSSProperties
                }
              />
            </button>
          ))}
        </div>
      </fieldset>

      {showFill && (
        <Segmented
          label="Fill"
          options={FILL_NAMES.map((f) => ({ value: f, label: FILL_LABELS[f], swatch: <FillSwatch fill={f} /> }))}
          value={fill}
          onChange={(f) => editor.setStyle({ fill: f })}
        />
      )}
      {showSize && (
        <Segmented
          label="Size"
          options={SIZE_NAMES.map((s) => ({ value: s, label: SIZE_LABELS[s], swatch: <span className="text-xs font-semibold uppercase">{s}</span> }))}
          value={size}
          onChange={(s) => editor.setStyle({ size: s })}
        />
      )}

      {selected.length > 0 && (
        <div className="flex items-center justify-between gap-0.5 sm:-mx-1 sm:border-t sm:border-line sm:px-0.5 sm:pt-3">
          <ActionButton label="Duplicate" onClick={() => editor.duplicate()} icon={<Copy className="size-4" />} />
          <ActionButton label="Bring to front" onClick={() => editor.bringToFront()} icon={<BringToFront className="size-4" />} />
          <ActionButton label="Send to back" onClick={() => editor.sendToBack()} icon={<SendToBack className="size-4" />} />
          <ActionButton label="Delete" onClick={() => editor.deleteSelected()} icon={<Trash2 className="size-4" />} danger />
        </div>
      )}
    </div>
  );
}

function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Array<{ value: T; label: string; swatch: React.ReactNode }>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 hidden text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-subtle sm:block">{label}</legend>
      <div className="flex rounded-[10px] bg-surface-muted p-0.5" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            aria-label={o.label}
            data-tip={o.label}
            onClick={() => onChange(o.value)}
            className="flex h-7 flex-1 items-center justify-center rounded-lg px-2.5 text-ink-muted transition aria-checked:bg-surface aria-checked:text-ink aria-checked:shadow-sm"
          >
            {o.swatch}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function FillSwatch({ fill }: { fill: FillName }) {
  const bg = fill === "solid" ? "bg-ink-muted" : fill === "tint" ? "bg-line-strong/70" : "bg-transparent";
  return <span className={`size-3.5 rounded-[4px] border-[1.5px] border-ink-muted ${bg}`} aria-hidden />;
}

function ActionButton({ label, onClick, icon, danger }: { label: string; onClick: () => void; icon: React.ReactNode; danger?: boolean }) {
  return (
    <button
      type="button"
      className={`icon-btn size-8 ${danger ? "hover:bg-danger-soft hover:text-danger" : ""}`}
      onClick={onClick}
      aria-label={label}
      data-tip={label}
    >
      {icon}
    </button>
  );
}
