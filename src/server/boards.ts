import { randomBytes } from "node:crypto";
import { and, eq, inArray, isNull } from "drizzle-orm";
import * as Y from "yjs";
import { z } from "zod";
import { DEFAULT_TITLE, MAX_TITLE_LENGTH, setTitle } from "@/lib/board/doc";
import { signCollabToken } from "./collab-token";
import type { Database } from "./db/client";
import { boards, shareLinks, type ShareRole } from "./db/schema";
import { assertCan, HttpError } from "./permissions";

export const shareTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{16,64}$/, "Invalid share link.");
export const createBoardSchema = z.object({
  title: z.string().trim().max(MAX_TITLE_LENGTH).optional(),
});
export const createLinkSchema = z.object({ role: z.enum(["edit", "view"]) });

export interface ResolvedLink {
  board: { id: string; title: string; updatedAt: Date };
  link: { id: string; role: ShareRole };
}

export interface PublicLink {
  id: string;
  token: string;
  role: ShareRole;
  createdAt: string;
}

export function generateShareToken(): string {
  return randomBytes(18).toString("base64url");
}

export function initialDocState(title: string): Uint8Array {
  const doc = new Y.Doc();
  setTitle(doc, title);
  return Y.encodeStateAsUpdate(doc);
}

/** Creates a board together with an owner link plus ready-to-share edit and view links. */
export async function createBoard(
  db: Database,
  input: z.infer<typeof createBoardSchema>,
): Promise<{ boardId: string; ownerToken: string }> {
  const title = input.title?.trim() || DEFAULT_TITLE;
  return db.transaction(async (tx) => {
    const [board] = await tx.insert(boards).values({ title, doc: initialDocState(title) }).returning({ id: boards.id });
    const ownerToken = generateShareToken();
    await tx.insert(shareLinks).values([
      { boardId: board.id, role: "owner", token: ownerToken },
      { boardId: board.id, role: "edit", token: generateShareToken() },
      { boardId: board.id, role: "view", token: generateShareToken() },
    ]);
    return { boardId: board.id, ownerToken };
  });
}

/** Looks up an active (non-revoked) share link. Returns null for unknown or revoked tokens. */
export async function resolveLink(db: Database, token: string): Promise<ResolvedLink | null> {
  if (!shareTokenSchema.safeParse(token).success) return null;
  const [row] = await db
    .select({
      boardId: boards.id,
      title: boards.title,
      updatedAt: boards.updatedAt,
      linkId: shareLinks.id,
      role: shareLinks.role,
    })
    .from(shareLinks)
    .innerJoin(boards, eq(boards.id, shareLinks.boardId))
    .where(and(eq(shareLinks.token, token), isNull(shareLinks.revokedAt)))
    .limit(1);
  if (!row) return null;
  return {
    board: { id: row.boardId, title: row.title, updatedAt: row.updatedAt },
    link: { id: row.linkId, role: row.role },
  };
}

export async function requireLink(db: Database, token: string): Promise<ResolvedLink> {
  const resolved = await resolveLink(db, token);
  if (!resolved) throw new HttpError(404, "This link is invalid or has been revoked.");
  return resolved;
}

export async function listLinks(db: Database, token: string): Promise<PublicLink[]> {
  const { board, link } = await requireLink(db, token);
  assertCan(link.role, "links:list");
  const rows = await db
    .select()
    .from(shareLinks)
    .where(and(eq(shareLinks.boardId, board.id), isNull(shareLinks.revokedAt)))
    .orderBy(shareLinks.createdAt);
  return rows.map(toPublicLink);
}

export async function createLink(db: Database, token: string, role: "edit" | "view"): Promise<PublicLink> {
  const { board, link } = await requireLink(db, token);
  assertCan(link.role, "links:create");
  const [row] = await db.insert(shareLinks).values({ boardId: board.id, role, token: generateShareToken() }).returning();
  return toPublicLink(row);
}

export async function revokeLink(db: Database, token: string, linkId: string): Promise<void> {
  const { board, link } = await requireLink(db, token);
  assertCan(link.role, "links:revoke");
  if (!z.uuid().safeParse(linkId).success) throw new HttpError(404, "Link not found.");
  const [target] = await db
    .select()
    .from(shareLinks)
    .where(and(eq(shareLinks.id, linkId), eq(shareLinks.boardId, board.id), isNull(shareLinks.revokedAt)));
  if (!target) throw new HttpError(404, "Link not found.");
  if (target.role === "owner") throw new HttpError(400, "The owner link cannot be revoked.");
  await db.update(shareLinks).set({ revokedAt: new Date() }).where(eq(shareLinks.id, linkId));
}

export async function deleteBoard(db: Database, token: string): Promise<void> {
  const { board, link } = await requireLink(db, token);
  assertCan(link.role, "board:delete");
  await db.delete(boards).where(eq(boards.id, board.id));
}

export async function issueCollabToken(db: Database, token: string, secret: string) {
  const { board, link } = await requireLink(db, token);
  const signed = signCollabToken({ boardId: board.id, linkId: link.id, role: link.role }, secret);
  return { ...signed, boardId: board.id, role: link.role };
}

/** Of the given link ids, returns those that still exist and are not revoked. */
export async function activeLinkIds(db: Database, linkIds: string[]): Promise<Set<string>> {
  if (linkIds.length === 0) return new Set();
  const rows = await db
    .select({ id: shareLinks.id })
    .from(shareLinks)
    .where(and(inArray(shareLinks.id, linkIds), isNull(shareLinks.revokedAt)));
  return new Set(rows.map((r) => r.id));
}

export async function loadBoardDoc(db: Database, boardId: string): Promise<Uint8Array | null | undefined> {
  const [row] = await db.select({ doc: boards.doc }).from(boards).where(eq(boards.id, boardId));
  if (!row) return undefined;
  return row.doc;
}

export async function saveBoardDoc(db: Database, boardId: string, state: Uint8Array, title: string): Promise<void> {
  await db
    .update(boards)
    .set({ doc: state, title: title.slice(0, MAX_TITLE_LENGTH), updatedAt: new Date() })
    .where(eq(boards.id, boardId));
}

function toPublicLink(row: typeof shareLinks.$inferSelect): PublicLink {
  return { id: row.id, token: row.token, role: row.role, createdAt: row.createdAt.toISOString() };
}
