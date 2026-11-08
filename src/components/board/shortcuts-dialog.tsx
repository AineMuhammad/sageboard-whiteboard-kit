"use client";

import { Dialog } from "@/components/ui/dialog";
import { modKeyLabel } from "@/lib/platform";

type Shortcut = [label: string, keys: string[][]];

/** keys: alternatives (outer) made of key combos (inner), e.g. [["⌘", "Z"]] or [["+"], ["−"]]. */
export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const mod = modKeyLabel();
  const groups: Array<[string, Shortcut[]]> = [
    [
      "Tools",
      [
        ["Select", [["V"]]],
        ["Hand", [["H"], ["Space"]]],
        ["Sticky note", [["N"]]],
        ["Rectangle", [["R"]]],
        ["Ellipse", [["O"]]],
        ["Arrow", [["A"]]],
        ["Pen", [["P"]]],
        ["Text", [["T"]]],
      ],
    ],
    [
      "Edit",
      [
        ["Undo", [[mod, "Z"]]],
        ["Redo", [[mod, "⇧", "Z"]]],
        ["Copy", [[mod, "C"]]],
        ["Paste", [[mod, "V"]]],
        ["Duplicate", [[mod, "D"]]],
        ["Select all", [[mod, "A"]]],
        ["Delete", [["⌫"]]],
        ["Edit text", [["Enter"]]],
      ],
    ],
    [
      "Arrange & view",
      [
        ["Nudge", [["←"], ["→"], ["↑"], ["↓"]]],
        ["Bring to front", [["]"]]],
        ["Send to back", [["["]]],
        ["Zoom in", [["+"]]],
        ["Zoom out", [["−"]]],
        ["Zoom to fit", [["⇧", "1"]]],
        ["Reset zoom", [["⇧", "0"]]],
        ["Shortcuts", [["?"]]],
      ],
    ],
  ];
  return (
    <Dialog open={open} onClose={onClose} title="Keyboard shortcuts" size="lg">
      <div className="grid gap-x-8 gap-y-6 sm:grid-cols-3">
        {groups.map(([title, items]) => (
          <section key={title}>
            <h3 className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-subtle">{title}</h3>
            <dl className="space-y-2 text-[13px]">
              {items.map(([label, alternatives]) => (
                <div key={label} className="flex items-center justify-between gap-3">
                  <dt className="text-ink-muted">{label}</dt>
                  <dd className="flex shrink-0 items-center gap-1">
                    {alternatives.map((combo, i) => (
                      <span key={i} className="flex items-center gap-0.5">
                        {combo.map((key) => (
                          <kbd key={key} className="kbd">
                            {key}
                          </kbd>
                        ))}
                      </span>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <p className="mt-6 border-t border-line pt-4 text-xs text-ink-subtle">
        Scroll to pan · {mod} + scroll or pinch to zoom · Shift while resizing keeps proportions
      </p>
    </Dialog>
  );
}
