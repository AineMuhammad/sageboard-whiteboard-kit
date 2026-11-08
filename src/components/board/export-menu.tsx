"use client";

import { Download, FileCode2, Image as ImageIcon } from "lucide-react";
import { useState } from "react";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";
import { exportToSvg } from "@/lib/board/export";
import { downloadBlob, exportFilename, svgToPngBlob } from "@/lib/board/export-browser";
import type { Measure } from "@/lib/board/text-layout";
import type { EditorSnapshot } from "@/lib/editor/editor";
import { Popover } from "./popover";

const EXPORT_BACKGROUND = "#FFFFFF";

export function ExportMenu({ snapshot, measure }: { snapshot: EditorSnapshot; measure: Measure }) {
  return (
    <Popover
      label="Export board"
      tip="Export"
      trigger={<Download className="size-[18px]" strokeWidth={1.75} aria-hidden />}
      triggerClassName="icon-btn"
      align="right"
    >
      {(close) => <ExportOptions snapshot={snapshot} measure={measure} onDone={close} />}
    </Popover>
  );
}

function ExportOptions({ snapshot, measure, onDone }: { snapshot: EditorSnapshot; measure: Measure; onDone: () => void }) {
  const toast = useToast();
  const hasSelection = snapshot.state.selectedIds.length > 0;
  const [selectionOnly, setSelectionOnly] = useState(false);
  const [background, setBackground] = useState(true);
  const [busy, setBusy] = useState<"png" | "svg" | null>(null);
  const empty = snapshot.shapes.length === 0;

  async function run(format: "png" | "svg") {
    setBusy(format);
    try {
      const result = exportToSvg(snapshot.shapes, {
        measure,
        background: background ? EXPORT_BACKGROUND : null,
        onlyIds: selectionOnly && hasSelection ? new Set(snapshot.state.selectedIds) : undefined,
      });
      const blob =
        format === "svg" ? new Blob([result.svg], { type: "image/svg+xml" }) : await svgToPngBlob(result, 2);
      downloadBlob(blob, exportFilename(snapshot.title, format));
      toast(`Exported ${format.toUpperCase()}`);
      onDone();
    } catch {
      toast("Export failed. Try a smaller selection.", "error");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="w-60">
      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-subtle">Export</p>
      {empty ? (
        <p className="rounded-xl bg-surface-muted px-3 py-3 text-sm text-ink-muted">Add something to the board to export it.</p>
      ) : (
        <>
          <div className="space-y-1">
            <ExportButton icon={<ImageIcon className="size-4" />} label="PNG image" hint="2× resolution" busy={busy === "png"} disabled={!!busy} onClick={() => run("png")} />
            <ExportButton icon={<FileCode2 className="size-4" />} label="SVG vector" hint="Scales to any size" busy={busy === "svg"} disabled={!!busy} onClick={() => run("svg")} />
          </div>
          <div className="mt-3 space-y-2 border-t border-line pt-3 text-sm">
            <Toggle label="Selection only" checked={selectionOnly && hasSelection} disabled={!hasSelection} onChange={setSelectionOnly} />
            <Toggle label="White background" checked={background} onChange={setBackground} />
          </div>
        </>
      )}
    </div>
  );
}

function ExportButton(props: { icon: React.ReactNode; label: string; hint: string; busy: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      disabled={props.disabled}
      className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left hover:bg-surface-hover disabled:opacity-60"
    >
      <span className="inline-flex size-8 items-center justify-center rounded-lg bg-brand-soft text-brand-soft-ink">
        {props.busy ? <Spinner /> : props.icon}
      </span>
      <span>
        <span className="block text-sm font-medium">{props.label}</span>
        <span className="block text-xs text-ink-muted">{props.hint}</span>
      </span>
    </button>
  );
}

function Toggle({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={`flex items-center justify-between gap-3 ${disabled ? "text-ink-subtle" : "text-ink"}`}>
      {label}
      <input
        type="checkbox"
        className="size-4 accent-[var(--brand)]"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}
