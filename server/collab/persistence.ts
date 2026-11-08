import { activeLinkIds, loadBoardDoc, saveBoardDoc } from "../../src/server/boards";
import type { Database } from "../../src/server/db/client";

/** Storage the collab server needs. Swap this out to persist somewhere other than Postgres. */
export interface Persistence {
  /** Returns the stored doc state, null for an empty board, or undefined if the board is gone. */
  load(boardId: string): Promise<Uint8Array | null | undefined>;
  save(boardId: string, state: Uint8Array, title: string): Promise<void>;
  /** Of the given share-link ids, returns those that are still valid. */
  activeLinks(linkIds: string[]): Promise<Set<string>>;
}

export function postgresPersistence(db: Database): Persistence {
  return {
    load: (boardId) => loadBoardDoc(db, boardId),
    save: (boardId, state, title) => saveBoardDoc(db, boardId, state, title),
    activeLinks: (linkIds) => activeLinkIds(db, linkIds),
  };
}
