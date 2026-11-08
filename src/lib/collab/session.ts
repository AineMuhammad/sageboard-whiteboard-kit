import type { Awareness } from "y-protocols/awareness";
import * as Y from "yjs";
import type { ShareRole } from "@/server/db/schema";

export type CollabStatus =
  /** First connection in progress. */
  | "connecting"
  /** Connected and in sync with the server. */
  | "online"
  /** Lost the connection; edits are kept locally and sync when it returns. */
  | "reconnecting"
  /** The share link was revoked or the board was deleted. */
  | "revoked"
  /** The collab server could not be reached or rejected us for another reason. */
  | "error";

export interface CollabState {
  status: CollabStatus;
  /** True once the initial document has been received. */
  synced: boolean;
  role: ShareRole | null;
}

/**
 * What the app needs from a realtime backend. The default implementation talks to the bundled
 * y-websocket server; see docs/COLLABORATION.md for Liveblocks, Y-Sweet and other hosted providers.
 */
export interface CollabSession {
  readonly doc: Y.Doc;
  readonly awareness: Awareness;
  getState(): CollabState;
  subscribe(listener: () => void): () => void;
  /** Try again after an error. */
  retry(): void;
  destroy(): void;
}

export interface CollabGrant {
  provider: string;
  url: string;
  room: string;
  token: string;
  expiresAt: number;
  role: ShareRole;
}

export class GrantError extends Error {
  constructor(readonly status: number) {
    super(status === 404 ? "This link is invalid or has been revoked." : "Could not join the board.");
  }
}

/** Exchanges the share-link token for a collab grant from the app's own API. */
export async function fetchGrant(shareToken: string): Promise<CollabGrant> {
  const res = await fetch(`/api/boards/${encodeURIComponent(shareToken)}/collab`, { method: "POST" });
  if (!res.ok) throw new GrantError(res.status);
  return res.json();
}

export async function createCollabSession(shareToken: string): Promise<CollabSession> {
  const { createWebsocketSession } = await import("./y-websocket-session");
  return createWebsocketSession(shareToken, new Y.Doc());
}
