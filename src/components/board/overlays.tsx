import { MousePointerClick, RotateCw, WifiOff } from "lucide-react";
import type { CollabStatus } from "@/lib/collab/session";

export function ConnectionBanner({ status, onRetry }: { status: CollabStatus; onRetry: () => void }) {
  const failed = status === "error";
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[4.5rem] z-20 flex justify-center px-3 sm:top-3">
      <div
        role="status"
        className="pointer-events-auto flex items-center gap-2.5 rounded-full border border-[#E6D49A] bg-warning-soft py-1.5 pl-3 pr-1.5 text-sm text-warning-ink shadow-float"
      >
        <WifiOff className="size-4 shrink-0" aria-hidden />
        <span>{failed ? "Can\u2019t reach the server." : "Reconnecting…"} Your edits will sync when you\u2019re back.</span>
        <button type="button" onClick={onRetry} className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:bg-surface-hover">
          <RotateCw className="size-3" aria-hidden /> Retry
        </button>
      </div>
    </div>
  );
}

export function EmptyHint({ readOnly }: { readOnly: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6" data-testid="empty-hint">
      <div className="max-w-xs text-center">
        <div className="mx-auto mb-3 inline-flex size-11 items-center justify-center rounded-2xl border border-line bg-surface text-brand shadow-float">
          <MousePointerClick className="size-5" aria-hidden />
        </div>
        <p className="font-medium text-ink">{readOnly ? "This board is empty" : "Your canvas is ready"}</p>
        <p className="mt-1 text-sm text-ink-muted">
          {readOnly ? "Content will appear here as soon as someone adds it." : "Pick a tool below — or press N for a sticky note, then click anywhere."}
        </p>
      </div>
    </div>
  );
}
