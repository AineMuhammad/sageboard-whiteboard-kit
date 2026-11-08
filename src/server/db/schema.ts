import { customType, index, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

const bytea = customType<{ data: Uint8Array; driverData: Buffer }>({
  dataType: () => "bytea",
  toDriver: (value) => Buffer.from(value),
  fromDriver: (value) => new Uint8Array(value),
});

export const shareRole = pgEnum("share_role", ["owner", "edit", "view"]);

export const boards = pgTable("boards", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Mirrors the title stored in the Yjs doc so pages can render it without loading the doc. */
  title: text("title").notNull().default("Untitled board"),
  /** Full Yjs document state (Y.encodeStateAsUpdate). Written by the collab server. */
  doc: bytea("doc"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const shareLinks = pgTable(
  "share_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    boardId: uuid("board_id")
      .notNull()
      .references(() => boards.id, { onDelete: "cascade" }),
    /** Unguessable capability token that appears in the share URL. */
    token: text("token").notNull().unique(),
    role: shareRole("role").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [index("share_links_board_id_idx").on(t.boardId)],
);

export type Board = typeof boards.$inferSelect;
export type ShareLink = typeof shareLinks.$inferSelect;
export type ShareRole = (typeof shareRole.enumValues)[number];
