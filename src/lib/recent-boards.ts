import { z } from "zod";
import { readJson, writeJson } from "./storage";

const KEY = "wb:recent-boards";
const MAX_RECENT = 12;

const recentSchema = z.array(
  z.object({
    token: z.string(),
    title: z.string(),
    role: z.enum(["owner", "edit", "view"]),
    openedAt: z.number(),
  }),
);
export type RecentBoard = z.infer<typeof recentSchema>[number];

/** Boards opened in this browser. There are no accounts, so this is the "my boards" list. */
export function loadRecentBoards(): RecentBoard[] {
  const parsed = recentSchema.safeParse(readJson(KEY, []));
  return parsed.success ? parsed.data.sort((a, b) => b.openedAt - a.openedAt) : [];
}

const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cachedBoards: RecentBoard[] = [];

/** useSyncExternalStore adapter: stable snapshots, updates across tabs via the storage event. */
export const recentBoardsStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    window.addEventListener("storage", listener);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", listener);
    };
  },
  getSnapshot(): RecentBoard[] {
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(KEY);
    } catch {
      raw = null;
    }
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cachedBoards = loadRecentBoards();
    }
    return cachedBoards;
  },
  getServerSnapshot(): RecentBoard[] | null {
    return null;
  },
};

function notify() {
  listeners.forEach((l) => l());
}

export function rememberBoard(board: Omit<RecentBoard, "openedAt">): void {
  const rest = loadRecentBoards().filter((b) => b.token !== board.token);
  writeJson(KEY, [{ ...board, openedAt: Date.now() }, ...rest].slice(0, MAX_RECENT));
  notify();
}

export function forgetBoard(token: string): void {
  writeJson(KEY, loadRecentBoards().filter((b) => b.token !== token));
  notify();
}
