"use client";

import { Keyboard, Link2, Share2 } from "lucide-react";
import { useState } from "react";
import { RoleBadge } from "@/components/home/role-badge";
import { Logo } from "@/components/ui/logo";
import { useToast } from "@/components/ui/toast";
import { MAX_TITLE_LENGTH } from "@/lib/board/doc";
import type { Measure } from "@/lib/board/text-layout";
import type { Peer } from "@/lib/collab/presence";
import type { CollabStatus } from "@/lib/collab/session";
import type { Editor, EditorSnapshot } from "@/lib/editor/editor";
import type { Identity } from "@/lib/identity";
import type { ShareRole } from "@/server/db/schema";
import { ExportMenu } from "./export-menu";
import { PresenceList } from "./presence-list";
import { ShareDialog } from "./share-dialog";

interface TopBarProps {
  editor: Editor;
  snapshot: EditorSnapshot;
  role: ShareRole;
  shareToken: string;
  status: CollabStatus;
  peers: Peer[];
  identity: Identity;
  onIdentityChange: (identity: Identity) => void;
  onShowShortcuts: () => void;
  measure: Measure;
}

export function TopBar(props: TopBarProps) {
  const { editor, snapshot, role, status } = props;
  const [shareOpen, setShareOpen] = useState(false);
  const toast = useToast();

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast("Link copied");
    } catch {
      toast("Couldn't copy the link", "error");
    }
  };

  return (
    <>
      <div className="panel absolute left-3 top-3 z-20 flex h-12 max-w-[calc(100%-1.5rem-9.5rem)] items-center gap-2 py-1.5 pl-2.5 pr-2 sm:max-w-[min(28rem,calc(100%-24rem))]">
        <Logo compact />
        <span className="h-5 w-px shrink-0 bg-line" aria-hidden />
        <BoardTitle editor={editor} title={snapshot.title} readOnly={snapshot.readOnly} />
        <span
          className={`size-2 shrink-0 rounded-full ${status === "online" ? "bg-brand" : "bg-[#C9A23A]"}`}
          role="img"
          aria-label={status === "online" ? "Connected" : "Reconnecting"}
          data-tip={status === "online" ? "All changes synced" : "Reconnecting…"}
        />
        {role === "view" && (
          <span className="hidden shrink-0 sm:inline-flex">
            <RoleBadge role="view" />
          </span>
        )}
      </div>

      <div className="panel absolute right-3 top-3 z-20 flex h-12 items-center gap-1 p-1.5">
        <PresenceList editor={editor} peers={props.peers} identity={props.identity} onIdentityChange={props.onIdentityChange} />
        <span className="mx-0.5 hidden h-5 w-px bg-line sm:block" aria-hidden />
        <button
          type="button"
          className="icon-btn hidden sm:inline-flex"
          onClick={props.onShowShortcuts}
          aria-label="Keyboard shortcuts"
          data-tip="Shortcuts · ?"
        >
          <Keyboard className="size-[18px]" strokeWidth={1.75} aria-hidden />
        </button>
        <ExportMenu snapshot={snapshot} measure={props.measure} />
        {role === "owner" ? (
          <button type="button" className="btn-primary h-9 rounded-[10px] px-2.5 sm:px-3.5" onClick={() => setShareOpen(true)}>
            <Share2 className="size-4" aria-hidden />
            <span className="hidden sm:inline">Share</span>
            <span className="sr-only sm:hidden">Share</span>
          </button>
        ) : (
          <button type="button" className="btn-secondary h-9 rounded-[10px] px-2.5 sm:px-3.5" onClick={copyLink}>
            <Link2 className="size-4" aria-hidden />
            <span className="hidden sm:inline">Copy link</span>
            <span className="sr-only sm:hidden">Copy link</span>
          </button>
        )}
      </div>

      {role === "owner" && shareOpen && <ShareDialog onClose={() => setShareOpen(false)} shareToken={props.shareToken} />}
    </>
  );
}

function BoardTitle({ editor, title, readOnly }: { editor: Editor; title: string; readOnly: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  if (readOnly) {
    return (
      <h1 className="min-w-0 truncate px-1 text-sm font-medium" data-testid="board-title">
        {title}
      </h1>
    );
  }
  const commit = () => {
    if (draft !== null && draft.trim() && draft !== title) editor.setTitle(draft);
    setDraft(null);
  };
  return (
    <input
      aria-label="Board title"
      data-testid="board-title"
      className="h-8 min-w-0 flex-1 truncate rounded-lg bg-transparent px-1.5 text-sm font-medium text-ink hover:bg-surface-hover focus:bg-surface-muted focus:outline-none"
      value={draft ?? title}
      maxLength={MAX_TITLE_LENGTH}
      onChange={(e) => setDraft(e.target.value)}
      onFocus={(e) => e.target.select()}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setDraft(null);
          requestAnimationFrame(() => (e.target as HTMLInputElement).blur());
        }
      }}
    />
  );
}
