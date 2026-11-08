"use client";

import { useEffect } from "react";
import type { Editor, Tool } from "@/lib/editor/editor";

const TOOL_KEYS: Record<string, Tool> = { v: "select", h: "hand", n: "sticky", r: "rect", o: "ellipse", a: "arrow", p: "pen", t: "text" };

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return el.isContentEditable || el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || !!el.closest("dialog[open]");
}

/** Keyboard shortcuts and system clipboard integration for the board. */
export function useBoardShortcuts(editor: Editor, { onShowShortcuts }: { onShowShortcuts: () => void }) {
  useEffect(() => {
    let toolBeforeSpace: Tool | null = null;

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      const { state } = editor.getSnapshot();

      if (key === " " && !e.repeat && !toolBeforeSpace) {
        e.preventDefault();
        toolBeforeSpace = state.tool;
        editor.setTool("hand");
        return;
      }
      if (mod && key === "z") {
        e.preventDefault();
        return e.shiftKey ? editor.redo() : editor.undo();
      }
      if (mod && key === "y") {
        e.preventDefault();
        return editor.redo();
      }
      if (mod && key === "a") {
        e.preventDefault();
        return editor.selectAll();
      }
      if (mod && key === "d") {
        e.preventDefault();
        return editor.duplicate();
      }
      if (mod && key === "0") {
        e.preventDefault();
        return editor.zoomTo(1);
      }
      if (mod) return;

      if (key === "delete" || key === "backspace") {
        e.preventDefault();
        return editor.deleteSelected();
      }
      if (key === "escape") {
        if (state.selectedIds.length) editor.clearSelection();
        else editor.setTool("select");
        return;
      }
      if (key === "enter" && state.selectedIds.length === 1) {
        e.preventDefault();
        return editor.startEditing(state.selectedIds[0]);
      }
      if (key.startsWith("arrow")) {
        const step = e.shiftKey ? 10 : 1;
        const dx = key === "arrowleft" ? -step : key === "arrowright" ? step : 0;
        const dy = key === "arrowup" ? -step : key === "arrowdown" ? step : 0;
        if (state.selectedIds.length) {
          e.preventDefault();
          editor.nudge(dx, dy);
        }
        return;
      }
      if (e.key === "?") return onShowShortcuts();
      if (e.key === "+" || e.key === "=") return editor.zoomIn();
      if (e.key === "-" || e.key === "_") return editor.zoomOut();
      if (e.shiftKey && e.code === "Digit1") return editor.zoomToFit();
      if (e.shiftKey && e.code === "Digit0") return editor.zoomTo(1);
      if (e.key === "]") return editor.bringToFront();
      if (e.key === "[") return editor.sendToBack();
      const tool = TOOL_KEYS[key];
      if (tool && !e.shiftKey && !e.altKey) editor.setTool(tool);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === " " && toolBeforeSpace) {
        editor.setTool(toolBeforeSpace);
        toolBeforeSpace = null;
      }
    };

    const onCopy = (e: ClipboardEvent) => {
      if (isTyping(e.target)) return;
      const text = e.type === "cut" ? editor.cutSelection() : editor.copySelection();
      if (!text) return;
      e.preventDefault();
      e.clipboardData?.setData("text/plain", text);
    };
    const onPaste = (e: ClipboardEvent) => {
      if (isTyping(e.target)) return;
      const text = e.clipboardData?.getData("text/plain");
      if (!text) return;
      e.preventDefault();
      editor.paste(text);
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    document.addEventListener("copy", onCopy);
    document.addEventListener("cut", onCopy);
    document.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("cut", onCopy);
      document.removeEventListener("paste", onPaste);
    };
  }, [editor, onShowShortcuts]);
}
