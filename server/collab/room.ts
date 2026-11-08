import * as awarenessProtocol from "y-protocols/awareness";
import * as Y from "yjs";
import { getTitle } from "../../src/lib/board/doc";
import type { Persistence } from "./persistence";
import { encodeAwareness, encodeSyncStep1, encodeUpdate, handleMessage } from "./protocol";

export interface Peer {
  readonly linkId: string;
  readonly canWrite: boolean;
  send(data: Uint8Array): void;
  close(code: number, reason: string): void;
}

const SAVE_DEBOUNCE_MS = 1_000;
const SAVE_MAX_WAIT_MS = 10_000;

/** One live board: its Y.Doc, presence, connected peers and debounced persistence. */
export class Room {
  readonly doc = new Y.Doc({ gc: true });
  readonly awareness = new awarenessProtocol.Awareness(this.doc);
  /** Awareness client ids each peer controls, so presence is cleaned up when it disconnects. */
  private readonly peers = new Map<Peer, Set<number>>();
  private saveTimer: NodeJS.Timeout | null = null;
  private firstUnsavedAt: number | null = null;
  private saving: Promise<void> = Promise.resolve();

  constructor(
    readonly boardId: string,
    private readonly persistence: Persistence,
    private readonly log: (message: string, error?: unknown) => void,
  ) {
    // The server is not a user; its own awareness state would show up as a phantom collaborator.
    this.awareness.setLocalState(null);
    this.doc.on("update", (update: Uint8Array, origin: unknown) => {
      this.broadcast(encodeUpdate(update), origin);
      if (origin !== this) this.scheduleSave();
    });
    this.awareness.on(
      "update",
      ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }, origin: unknown) => {
        const owned = this.peers.get(origin as Peer);
        if (owned) {
          added.forEach((id) => owned.add(id));
          removed.forEach((id) => owned.delete(id));
        }
        this.broadcast(encodeAwareness(this.awareness, [...added, ...updated, ...removed]), null);
      },
    );
  }

  get size(): number {
    return this.peers.size;
  }

  get linkIds(): string[] {
    return [...new Set([...this.peers.keys()].map((p) => p.linkId))];
  }

  load(state: Uint8Array | null): void {
    // Loading is not an edit, so it must not trigger a save or be broadcast as one.
    if (state && state.byteLength > 0) Y.applyUpdate(this.doc, state, this);
  }

  join(peer: Peer): void {
    this.peers.set(peer, new Set());
    peer.send(encodeSyncStep1(this.doc));
    const states = [...this.awareness.getStates().keys()];
    if (states.length > 0) peer.send(encodeAwareness(this.awareness, states));
  }

  receive(peer: Peer, data: Uint8Array): void {
    try {
      const { reply } = handleMessage(this, data, { canWrite: peer.canWrite, origin: peer });
      if (reply) peer.send(reply);
    } catch (error) {
      this.log(`Dropping malformed message on board ${this.boardId}`, error);
      peer.close(4400, "Malformed message");
    }
  }

  leave(peer: Peer): void {
    const owned = this.peers.get(peer);
    this.peers.delete(peer);
    if (owned && owned.size > 0) awarenessProtocol.removeAwarenessStates(this.awareness, [...owned], null);
  }

  closePeers(filter: (peer: Peer) => boolean, code: number, reason: string): void {
    for (const peer of [...this.peers.keys()]) {
      if (filter(peer)) {
        this.leave(peer);
        peer.close(code, reason);
      }
    }
  }

  private broadcast(message: Uint8Array, origin: unknown): void {
    for (const peer of this.peers.keys()) {
      if (peer !== origin) peer.send(message);
    }
  }

  private scheduleSave(): void {
    const now = Date.now();
    this.firstUnsavedAt ??= now;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    const wait = Math.max(0, Math.min(SAVE_DEBOUNCE_MS, this.firstUnsavedAt + SAVE_MAX_WAIT_MS - now));
    this.saveTimer = setTimeout(() => void this.flush(), wait);
  }

  /** Writes the current doc state now. Saves are serialized so an older state never wins. */
  flush(): Promise<void> {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    if (this.firstUnsavedAt === null) return this.saving;
    this.firstUnsavedAt = null;
    this.saving = this.saving.then(async () => {
      try {
        await this.persistence.save(this.boardId, Y.encodeStateAsUpdate(this.doc), getTitle(this.doc));
      } catch (error) {
        this.log(`Failed to save board ${this.boardId}`, error);
        this.firstUnsavedAt = Date.now();
        this.scheduleSave();
      }
    });
    return this.saving;
  }

  destroy(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.awareness.destroy();
    this.doc.destroy();
  }
}
