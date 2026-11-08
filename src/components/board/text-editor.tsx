"use client";

import { useEffect, useRef } from "react";
import type { Shape } from "@/lib/board/shapes";
import { FONT_SIZE, INK_TEXT, LINE_HEIGHT, PALETTE, SHAPE_TEXT_PADDING, STICKY_PADDING } from "@/lib/board/styles";
import { fitText, textBlockHeight, type Measure } from "@/lib/board/text-layout";
import { worldToScreen, type Camera } from "@/lib/editor/camera";
import type { Editor } from "@/lib/editor/editor";

/**
 * A textarea laid exactly over the shape being edited, using the same font sizing and padding as
 * the SVG renderer so text doesn't jump when editing starts or ends.
 */
export function TextEditor({ editor, shape, camera, measure }: { editor: Editor; shape: Shape; camera: Camera; measure: Measure }) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.setSelectionRange(el.value.length, el.value.length);
  }, [shape.id]);

  if (shape.type === "arrow" || shape.type === "pen") return null;
  const z = camera.z;
  const topLeft = worldToScreen({ x: shape.x, y: shape.y }, camera);

  let fontSize: number;
  let padX = 0;
  let padTop = 0;
  let align: "left" | "center" = "left";
  let color = INK_TEXT;
  if (shape.type === "text") {
    fontSize = FONT_SIZE[shape.size];
    color = PALETTE[shape.color].stroke;
  } else {
    const inset = shape.type === "ellipse" ? Math.min(shape.w, shape.h) * 0.15 : 0;
    const pad = (shape.type === "sticky" ? STICKY_PADDING : SHAPE_TEXT_PADDING) + inset;
    const inner = { w: Math.max(1, shape.w - pad * 2), h: Math.max(1, shape.h - pad * 2) };
    const fitted = fitText(shape.text || " ", inner.w, inner.h, measure);
    fontSize = fitted.fontSize;
    padX = pad;
    padTop = pad + Math.max(0, (inner.h - textBlockHeight(fitted.lines.length, fontSize)) / 2);
    align = "center";
    if (shape.type !== "sticky" && shape.fill === "solid") color = PALETTE[shape.color].onSolid;
  }
  const height = shape.type === "text" ? Math.max(shape.h, fontSize * LINE_HEIGHT) : shape.h;

  return (
    <textarea
      ref={ref}
      data-canvas-ignore
      aria-label="Edit text"
      value={shape.text}
      onChange={(e) => editor.setText(shape.id, e.target.value)}
      onBlur={() => editor.stopEditing()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape" || (e.key === "Enter" && (e.metaKey || e.ctrlKey))) {
          e.preventDefault();
          editor.stopEditing();
        }
      }}
      onPointerDown={(e) => e.stopPropagation()}
      spellCheck
      className="absolute resize-none overflow-hidden border-0 bg-transparent p-0 outline-none [overflow-wrap:anywhere]"
      style={{
        left: topLeft.x,
        top: topLeft.y,
        width: shape.w * z,
        height: height * z,
        padding: `${padTop * z}px ${padX * z}px 0`,
        fontSize: fontSize * z,
        lineHeight: LINE_HEIGHT,
        textAlign: align,
        color,
        caretColor: "var(--brand)",
        fontFamily: "inherit",
      }}
    />
  );
}
