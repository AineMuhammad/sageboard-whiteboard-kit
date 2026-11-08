# Decisions

Choices made where the brief left room. Each one notes how to change it.

## Product

- **No user accounts. Access is by capability link.** Each board gets three links when it is created:
  owner, edit and view. The owner link can create and revoke links and delete the board. "Your boards" on
  the home page is kept in `localStorage`. Names and cursor colors are anonymous and saved per browser
  (`src/lib/identity.ts`).
  *To add auth:* put Auth.js/Clerk in front, add an `owner_user_id` to `boards`, and replace
  `loadIdentity()` with the signed-in user. `assertCan()` in `src/server/permissions.ts` is the single
  place permissions are checked.
- **Share links can't be upgraded or downgraded.** To change someone's access, revoke their link and send
  a new one. This keeps links simple and easy to audit.
- **Revocation takes effect within 30 seconds for open sessions.** HTTP requests check it immediately.
  The collab server re-checks connected links on an interval (`COLLAB_REVALIDATE_MS`).
- **Product name is "Sageboard".** It is set in one place, `src/lib/brand.ts`.
- **Light theme only.** All UI colors are CSS variables in `src/app/globals.css`, so a dark theme is a
  matter of adding a block of variables. The canvas palette is fixed so exports look the same everywhere.

## Editor

- **Rendering uses SVG, not `<canvas>`.** Shapes stay crisp at every zoom, the DOM is easy to inspect
  and test, and the same render code produces the export (below). This performs well up to a few
  thousand shapes. A much larger board would need viewport culling or a canvas renderer.
- **One renderer for screen and export.** `src/lib/board/render.ts` turns a shape into a plain tree of
  SVG nodes. React draws that tree on screen, and `exportToSvg` serializes it to a string, so exports
  match the screen exactly. To change how a shape looks, edit that one file.
- **One nested `Y.Map` per shape.** If two people change different fields of the same shape at once (one
  moves it, one recolors it), both changes survive. Two writes to the same field resolve to the same
  value on every client (CRDT last-writer-wins).
- **Text is a plain string field, not `Y.Text`.** If two people type into the same sticky note at the same
  moment, the last write wins. This keeps the model simple. To merge text character by character, switch
  the `text` field to `Y.Text` and bind the textarea to it.
- **Undo is per user.** Each client has a `Y.UndoManager` that only tracks its own transactions, so undo
  never reverts a teammate's change. A whole gesture (a drag, resize, text edit or paste) undoes as one
  step.
- **Arrows bind to sticky notes, rectangles, ellipses and text, not to pens or other arrows.** A bound end
  is recalculated from the target shape whenever it is drawn, so it follows the shape when moved. When a
  target is deleted, the arrow keeps its last position.
- **Style controls use named tokens.** Sizes are S/M/L, fills are none/soft/solid, and colors come from an
  8-color palette, so boards stay visually consistent.
- **The clipboard uses plain text.** Copy writes a validated JSON payload, so shapes paste between boards
  and tabs. Pasting ordinary text creates a text shape. Pasted data is validated before use.
- **On touch screens, dragging empty canvas with the Select tool pans.** Two-finger pinch zooms.

## Collaboration and infrastructure

- **Self-hosted collab server built on the y-websocket protocol, written for this kit.** It is not
  `@y/websocket-server`, because enforcing read-only, re-checking revoked links and saving to Postgres
  each need hooks that package doesn't expose. Any y-websocket client can connect to it.
  See `docs/COLLABORATION.md`.
- **The collab server runs as a separate process.** Vercel serverless functions aren't a good fit for
  long-lived rooms, so the Next.js app deploys to Vercel and the collab server deploys to a container host
  (Fly, Railway, Render). The app and collab server share only `DATABASE_URL` and `COLLAB_SECRET`.
- **Run one collab instance.** Rooms are kept in memory. Scaling out needs sticky routing by board id
  or y-redis.
- **Tabs sync only through the server.** Cross-tab BroadcastChannel sync is turned off, so read-only
  enforcement can't be bypassed between two tabs in the same browser.
- **The full Yjs state is stored as `bytea` on `boards`.** Saves are debounced (about 1s, at most every
  10s) and flushed on shutdown. Update logs and history snapshots are left out on purpose.
- **Postgres driver is `postgres` (postgres.js) with `prepare: false`.** It works with local Postgres and
  with Neon's pooled (PgBouncer) connection strings.

## Export

- **Export runs in the browser.** SVG export is pure string generation (unit-tested). PNG export
  rasterizes that SVG with a `<canvas>` at 2×, capped at 16 megapixels.
- **Exported files reference the font by name and don't embed it.** SVG files reference `Geist` with
  system fallbacks. Browsers don't load web fonts inside SVG images, so PNGs render with the system
  sans-serif and text spacing can differ slightly from the screen. To match exactly, embed the font as a
  base64 `@font-face` inside the exported SVG.
- **Exports include a white background by default.** Turn it off in the export menu for a transparent
  background.

## Testing

- Unit tests (Vitest) cover the CRDT merge behavior, per-user undo, geometry, text layout, clipboard,
  export output, the editor state machine, tokens, the role matrix and protocol enforcement.
- Integration tests (Vitest, real Postgres) call the route handlers directly and run a real collab server
  with real y-websocket clients.
- E2E tests (Playwright) run a production build on ports 3100/1235 against `TEST_DATABASE_URL`, so they
  can run alongside `npm run dev`.
- Test helpers refuse to run against any database whose name doesn't contain `test`.

## Not included (deliberately)

- Rate limiting on board creation. Add Vercel Firewall rules or Upstash rate limiting in
  `src/app/api/boards/route.ts`.
- Shape rotation, grouping, images, comments, version history and offline persistence (IndexedDB via
  `y-indexeddb` would slot into `y-websocket-session.ts`).
