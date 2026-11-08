"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useEditor, useEditorSnapshot } from "@/hooks/use-editor";
import { usePeers } from "@/hooks/use-peers";
import { createCanvasMeasure, type ResettableMeasure } from "@/lib/board/measure-browser";
import type { Point } from "@/lib/board/geometry";
import type { CollabSession, CollabStatus } from "@/lib/collab/session";
import { loadIdentity, saveIdentity, type Identity } from "@/lib/identity";
import { rememberBoard } from "@/lib/recent-boards";
import type { Editor } from "@/lib/editor/editor";
import type { ShareRole } from "@/server/db/schema";
import { Canvas } from "./canvas";
import { ConnectionBanner, EmptyHint } from "./overlays";
import { ShortcutsDialog } from "./shortcuts-dialog";
import { StylePanel } from "./style-panel";
import { Toolbar, UndoRedo, ZoomControls } from "./toolbar";
import { TopBar } from "./top-bar";
import { useBoardShortcuts } from "./use-board-shortcuts";

interface WorkspaceProps {
  session: CollabSession;
  status: CollabStatus;
  role: ShareRole;
  shareToken: string;
  initialTitle: string;
  onRetry: () => void;
}

export function Workspace(props: WorkspaceProps) {
  const measure = useMemo(() => createCanvasMeasure(), []);
  const editor = useEditor(props.session.doc, props.role === "view", measure);
  return <WorkspaceInner {...props} editor={editor} measure={measure} />;
}

function WorkspaceInner({
  session,
  status,
  role,
  shareToken,
  editor,
  measure,
  onRetry,
}: WorkspaceProps & { editor: Editor; measure: ResettableMeasure }) {
  const snapshot = useEditorSnapshot(editor);
  const peers = usePeers(session.awareness);
  const [identity, setIdentity] = useState<Identity>(() => loadIdentity());
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [fontsVersion, setFontsVersion] = useState(0);
  const readOnly = role === "view";
  const { awareness } = session;

  // Re-measure text once web fonts have loaded so wrapping matches the final glyphs.
  useEffect(() => {
    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (cancelled) return;
      measure.reset();
      setFontsVersion((v) => v + 1);
    });
    return () => {
      cancelled = true;
    };
  }, [measure]);

  // Publish who we are; selection and cursor are patched in as they change.
  useEffect(() => {
    awareness.setLocalStateField("user", identity);
    awareness.setLocalStateField("role", role);
  }, [awareness, identity, role]);

  useEffect(() => {
    awareness.setLocalStateField("selection", snapshot.state.selectedIds);
  }, [awareness, snapshot.state.selectedIds]);

  const pendingCursor = useRef<Point | null | undefined>(undefined);
  const onCursor = useCallback(
    (world: Point | null) => {
      // Coalesce cursor updates to one per animation frame.
      const scheduled = pendingCursor.current !== undefined;
      pendingCursor.current = world;
      if (scheduled) return;
      requestAnimationFrame(() => {
        awareness.setLocalStateField("cursor", pendingCursor.current ?? null);
        pendingCursor.current = undefined;
      });
    },
    [awareness],
  );

  useEffect(() => {
    document.title = `${snapshot.title} · Board`;
    rememberBoard({ token: shareToken, title: snapshot.title, role });
  }, [snapshot.title, shareToken, role]);

  const showShortcuts = useCallback(() => setShortcutsOpen(true), []);
  useBoardShortcuts(editor, { onShowShortcuts: showShortcuts });

  const updateIdentity = (next: Identity) => setIdentity(saveIdentity(next));

  return (
    <div className="fixed inset-0 overflow-hidden bg-canvas" data-testid="board">
      <Canvas
        editor={editor}
        snapshot={snapshot}
        peers={peers}
        measure={measure}
        fontsVersion={fontsVersion}
        onCursor={onCursor}
      />
      <TopBar
        editor={editor}
        snapshot={snapshot}
        role={role}
        shareToken={shareToken}
        status={status}
        peers={peers}
        identity={identity}
        onIdentityChange={updateIdentity}
        onShowShortcuts={showShortcuts}
        measure={measure}
      />
      {status !== "online" && <ConnectionBanner status={status} onRetry={onRetry} />}
      {snapshot.shapes.length === 0 && <EmptyHint readOnly={readOnly} />}
      {!readOnly && <Toolbar editor={editor} tool={snapshot.state.tool} />}
      {!readOnly && <StylePanel editor={editor} snapshot={snapshot} />}
      {!readOnly && <UndoRedo editor={editor} canUndo={snapshot.canUndo} canRedo={snapshot.canRedo} />}
      <ZoomControls editor={editor} zoom={snapshot.state.camera.z} readOnly={readOnly} />
      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}
