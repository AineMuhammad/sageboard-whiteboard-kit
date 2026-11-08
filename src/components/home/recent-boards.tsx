"use client";

import { LayoutGrid, X } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { PALETTE } from "@/lib/board/styles";
import { COLOR_NAMES } from "@/lib/board/shapes";
import { forgetBoard, recentBoardsStore } from "@/lib/recent-boards";
import { RoleBadge } from "./role-badge";

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

function timeAgo(timestamp: number): string {
  const minutes = Math.round((timestamp - Date.now()) / 60_000);
  if (Math.abs(minutes) < 60) return minutes === 0 ? "just now" : relative.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return relative.format(hours, "hour");
  return relative.format(Math.round(hours / 24), "day");
}

/** Stable per-board accent so cards are easy to tell apart at a glance. */
function accent(token: string) {
  let hash = 0;
  for (const ch of token) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const names = COLOR_NAMES.filter((c) => c !== "ink");
  return PALETTE[names[hash % names.length]];
}

export function RecentBoards() {
  const boards = useSyncExternalStore(
    recentBoardsStore.subscribe,
    recentBoardsStore.getSnapshot,
    recentBoardsStore.getServerSnapshot,
  );

  return (
    <section aria-labelledby="recent-heading" className="mx-auto w-full max-w-6xl px-4 sm:px-6">
      <div className="mb-4 flex items-end justify-between">
        <h2 id="recent-heading" className="text-lg font-semibold tracking-tight">
          Your boards
        </h2>
        <p className="text-sm text-ink-muted">Saved in this browser</p>
      </div>

      {boards === null ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Loading your boards">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[78px] animate-pulse rounded-2xl border border-line bg-surface/70" />
          ))}
        </div>
      ) : boards.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-line-strong bg-surface/60 px-6 py-12 text-center">
          <div className="mb-3 inline-flex size-11 items-center justify-center rounded-2xl bg-brand-soft text-brand-soft-ink">
            <LayoutGrid className="size-5" aria-hidden />
          </div>
          <p className="font-medium">No boards yet</p>
          <p className="mt-1 max-w-sm text-sm text-ink-muted">
            Boards you create or open from a share link will show up here.
          </p>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {boards.map((board) => (
            <li key={board.token} className="group relative">
              <Link
                href={`/b/${board.token}`}
                className="flex items-center gap-3.5 rounded-2xl border border-line bg-surface p-3.5 pr-12 shadow-[0_1px_2px_rgb(30_39_33/0.04)] transition duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-float"
              >
                <span
                  className="inline-flex size-12 shrink-0 items-center justify-center rounded-xl font-display text-2xl"
                  style={{ backgroundColor: accent(board.token).tint, color: accent(board.token).stroke }}
                  aria-hidden
                >
                  {board.title.trim().charAt(0).toUpperCase() || "B"}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-medium tracking-tight">{board.title}</span>
                  <span className="mt-1.5 flex items-center gap-2 text-xs text-ink-muted">
                    <RoleBadge role={board.role} />
                    <span className="truncate">Opened {timeAgo(board.openedAt)}</span>
                  </span>
                </span>
              </Link>
              <button
                type="button"
                onClick={() => forgetBoard(board.token)}
                className="icon-btn absolute right-2 top-1/2 size-8 -translate-y-1/2 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                aria-label={`Remove ${board.title} from this list`}
              >
                <X className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
