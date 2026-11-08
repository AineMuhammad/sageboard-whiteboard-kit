"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

interface PopoverProps {
  label: string;
  tip?: string;
  trigger: ReactNode;
  triggerClassName?: string;
  align?: "left" | "right";
  children: (close: () => void) => ReactNode;
}

/**
 * Click-to-open panel that closes on outside click or Escape. Focus returns to the trigger when
 * it is dismissed from inside (Escape or an action), but not when the user clicks elsewhere.
 */
export function Popover({ label, tip, trigger, triggerClassName = "", align = "left", children }: PopoverProps) {
  const [{ open, refocus }, setState] = useState({ open: false, refocus: false });
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) {
      if (refocus) button.current?.focus();
      return;
    }
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setState({ open: false, refocus: false });
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setState({ open: false, refocus: true });
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open, refocus]);

  const close = () => setState({ open: false, refocus: true });

  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        className={triggerClassName}
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        data-tip={open ? undefined : tip}
        onClick={() => setState({ open: !open, refocus: false })}
      >
        {trigger}
      </button>
      {open && (
        <div
          id={id}
          role="dialog"
          aria-label={label}
          className={`animate-pop absolute top-[calc(100%+10px)] z-30 rounded-2xl border border-line bg-surface p-3 shadow-pop ${align === "right" ? "right-0" : "left-0"}`}
        >
          {children(close)}
        </div>
      )}
    </div>
  );
}
