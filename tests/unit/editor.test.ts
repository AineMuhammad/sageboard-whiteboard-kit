import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import { readShapes } from "@/lib/board/doc";
import { approximateMeasure } from "@/lib/board/text-layout";
import { Editor, type PointerInfo } from "@/lib/editor/editor";
import { connect } from "./helpers";

function makeEditor(doc = new Y.Doc(), readOnly = false) {
  let n = 0;
  const editor = new Editor(doc, { readOnly, measure: approximateMeasure, createId: () => `id-${++n}` });
  editor.attach();
  return editor;
}

function pointer(x: number, y: number, extra: Partial<PointerInfo> = {}): PointerInfo {
  return { screen: { x, y }, pointerId: 1, button: 0, pointerType: "mouse", shiftKey: false, altKey: false, modKey: false, ...extra };
}

function drag(editor: Editor, from: [number, number], to: [number, number], extra: Partial<PointerInfo> = {}) {
  editor.pointerDown(pointer(...from, extra));
  editor.pointerMove(pointer((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, extra));
  editor.pointerMove(pointer(...to, extra));
  editor.pointerUp(pointer(...to, extra));
}

describe("Editor", () => {
  it("draws a rectangle by dragging and selects it", () => {
    const editor = makeEditor();
    editor.setTool("rect");
    drag(editor, [100, 100], [300, 220]);
    const [shape] = editor.getSnapshot().shapes;
    expect(shape).toMatchObject({ type: "rect", x: 100, y: 100, w: 200, h: 120 });
    expect(editor.getSnapshot().state).toMatchObject({ tool: "select", selectedIds: [shape.id] });
  });

  it("moves, resizes and undoes as single steps", () => {
    const editor = makeEditor();
    editor.setTool("rect");
    drag(editor, [0, 0], [100, 100]);
    drag(editor, [50, 50], [150, 50]); // move right by 100
    expect(editor.getSnapshot().shapes[0]).toMatchObject({ x: 100, y: 0 });
    drag(editor, [200, 100], [250, 150]); // drag the south-east handle
    expect(editor.getSnapshot().shapes[0]).toMatchObject({ x: 100, y: 0, w: 150, h: 150 });

    editor.undo();
    expect(editor.getSnapshot().shapes[0]).toMatchObject({ x: 100, w: 100, h: 100 });
    editor.undo();
    expect(editor.getSnapshot().shapes[0]).toMatchObject({ x: 0, y: 0 });
    editor.undo();
    expect(editor.getSnapshot().shapes).toHaveLength(0);
    editor.redo();
    expect(editor.getSnapshot().shapes).toHaveLength(1);
  });

  it("multi-selects with a marquee and shift-click", () => {
    const editor = makeEditor();
    for (const x of [0, 300, 600]) {
      editor.setTool("rect");
      drag(editor, [x, 0], [x + 100, 100]);
    }
    editor.clearSelection();
    drag(editor, [-20, -20], [420, 50]);
    expect(editor.getSnapshot().state.selectedIds).toHaveLength(2);
    editor.pointerDown(pointer(650, 50, { shiftKey: true }));
    editor.pointerUp(pointer(650, 50, { shiftKey: true }));
    expect(editor.getSnapshot().state.selectedIds).toHaveLength(3);
  });

  it("binds a new arrow to the shapes under its start and end points", () => {
    const editor = makeEditor();
    editor.setTool("rect");
    drag(editor, [0, 0], [100, 100]);
    editor.setTool("rect");
    drag(editor, [300, 0], [400, 100]);
    const [a, b] = editor.getSnapshot().shapes;
    editor.setTool("arrow");
    drag(editor, [50, 50], [350, 50]);
    const arrow = editor.getSnapshot().shapes.find((s) => s.type === "arrow")!;
    expect(arrow).toMatchObject({ start: { bind: a.id }, end: { bind: b.id } });
  });

  it("copies and pastes with fresh ids", () => {
    const editor = makeEditor();
    editor.setTool("sticky");
    editor.pointerDown(pointer(100, 100));
    editor.pointerUp(pointer(100, 100));
    editor.setText(editor.getSnapshot().state.editingId!, "Hello");
    editor.stopEditing();
    const copied = editor.copySelection()!;
    editor.paste(copied);
    const shapes = editor.getSnapshot().shapes;
    expect(shapes).toHaveLength(2);
    expect(new Set(shapes.map((s) => s.id)).size).toBe(2);
    expect(shapes.every((s) => s.type === "sticky" && s.text === "Hello")).toBe(true);
  });

  it("removes text shapes that are left empty", () => {
    const editor = makeEditor();
    editor.setTool("text");
    editor.pointerDown(pointer(10, 10));
    editor.pointerUp(pointer(10, 10));
    expect(editor.getSnapshot().shapes).toHaveLength(1);
    editor.stopEditing();
    expect(editor.getSnapshot().shapes).toHaveLength(0);
  });

  it("refuses every write in read-only mode", () => {
    const doc = new Y.Doc();
    const editorDoc = new Y.Doc();
    connect(doc, editorDoc);
    const writer = makeEditor(doc);
    writer.setTool("rect");
    drag(writer, [0, 0], [100, 100]);

    const viewer = makeEditor(editorDoc, true);
    viewer.setTool("rect");
    expect(viewer.getSnapshot().state.tool).toBe("select");
    viewer.selectAll();
    drag(viewer, [50, 50], [250, 250]);
    viewer.deleteSelected();
    viewer.paste(writer.copySelection()!);
    viewer.setTitle("Hacked");
    expect(readShapes(editorDoc)).toEqual(readShapes(doc));
    expect(readShapes(doc)[0]).toMatchObject({ x: 0, y: 0 });
  });

  it("reflects collaborators' changes live", () => {
    const docA = new Y.Doc();
    const docB = new Y.Doc();
    connect(docA, docB);
    const a = makeEditor(docA);
    const b = makeEditor(docB);
    a.setTool("ellipse");
    drag(a, [0, 0], [80, 80]);
    expect(b.getSnapshot().shapes).toHaveLength(1);
    expect(b.getSnapshot().shapes[0].type).toBe("ellipse");
  });

  it("zooms around the viewport center and fits content", () => {
    const editor = makeEditor();
    editor.setViewport(1000, 800);
    editor.zoomIn();
    expect(editor.getSnapshot().state.camera.z).toBe(1.25);
    editor.setTool("rect");
    drag(editor, [0, 0], [100, 100]);
    editor.zoomToFit();
    expect(editor.getSnapshot().state.camera.z).toBeLessThanOrEqual(1);
  });
});
