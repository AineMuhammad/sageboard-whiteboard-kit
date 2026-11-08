"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import type * as Y from "yjs";
import type { Measure } from "@/lib/board/text-layout";
import { Editor, type EditorSnapshot } from "@/lib/editor/editor";

/** One Editor per doc/mode; it observes the doc only while mounted. */
export function useEditor(doc: Y.Doc, readOnly: boolean, measure: Measure): Editor {
  const editor = useMemo(() => new Editor(doc, { readOnly, measure }), [doc, readOnly, measure]);
  useEffect(() => editor.attach(), [editor]);
  return editor;
}

export function useEditorSnapshot(editor: Editor): EditorSnapshot {
  return useSyncExternalStore(editor.subscribe, editor.getSnapshot, editor.getSnapshot);
}
