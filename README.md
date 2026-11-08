# Sageboard: multiplayer whiteboard starter kit

Sageboard is a production-ready starting point for a collaborative whiteboard. It has an infinite canvas
with sticky notes, shapes, arrows that attach to shapes, freehand ink and text. Edits sync in real time
through Yjs CRDTs, so changes made at the same moment merge without conflicts, and you can see everyone's
cursor, name and selection. Boards are saved to Postgres and shared by link with edit or view-only access,
and any board can be exported to PNG or SVG. It is built on Next.js, TypeScript, Tailwind and Drizzle,
covered by unit, integration and end-to-end tests, and set up to deploy to Vercel + Neon with a
self-hostable collab server. Swapping that server for a hosted provider changes one file.

## Screenshots

> Replace these with screenshots of your own branded version.

| Board | Live collaboration |
| --- | --- |
| ![Board](docs/screenshots/board.png) | ![Collaboration](docs/screenshots/collaboration.png) |
| **Share links** | **Home** |
| ![Share dialog](docs/screenshots/share.png) | ![Home page](docs/screenshots/home.png) |

## Features

- **Infinite canvas:** pan (scroll, Space+drag, Hand tool, middle mouse, one finger on touch) and zoom
  (Ctrl/⌘+scroll, trackpad pinch, two-finger pinch, zoom controls, zoom to fit).
- **Tools:** sticky notes, rectangles, ellipses, arrows that attach to shapes and follow them, freehand
  pen, and text. Sticky-note text shrinks automatically to fit.
- **Editing:** select, move, resize from 8 handles (Shift keeps the aspect ratio), marquee and
  Shift-click multi-select, copy/cut/paste between boards, duplicate, bring to front / send to back,
  arrow-key nudge, and colors, fills and sizes from a curated palette.
- **Per-user undo/redo:** each person's undo history only contains their own changes.
- **Real-time collaboration:** Yjs CRDT sync, live cursors with names and colors, a presence list (click
  someone to jump to their cursor), outlines around what others have selected, and a reconnecting
  banner while offline.
- **Share links:** owner, edit and view-only links. Owners can create or revoke links and delete the
  board. View-only access is enforced on the server, and revoked links stop working within seconds,
  even for people who already have the board open.
- **Saved to Postgres:** every board is stored and reloaded automatically.
- **Export:** PNG (2×) or SVG of the whole board or just the selection, with or without a background.
- **Accessible and responsive:** keyboard shortcuts (press `?`), labelled controls, visible focus rings,
  AA color contrast, works on screens down to 375px, and respects reduced-motion settings.
- **Every state handled:** loading, empty, error, revoked-link and offline states on every screen.

## Stack

| Layer | Choice |
| --- | --- |
| App | Next.js 16 (App Router, Cache Components), React 19, TypeScript strict |
| Styling | Tailwind CSS 4, with design tokens as CSS variables |
| Realtime | Yjs + y-websocket protocol, with a bundled Node collab server (`ws`) |
| Database | PostgreSQL (Neon in production) with Drizzle ORM and postgres.js |
| Validation | zod at every server boundary (API bodies, tokens, pasted data, remote presence) |
| Tests | Vitest (unit + integration against real Postgres) and Playwright (e2e) |
| CI | GitHub Actions with a Postgres service container |

## Quickstart

Requires Node 22+ and Docker (or any Postgres 15+).

```bash
git clone <your-repo-url> sageboard && cd sageboard
npm install
cp .env.example .env            # the defaults work with docker-compose
npm run db:up                   # Postgres on localhost:5434 (also creates whiteboard_test)
npm run db:migrate
npm run db:migrate:test         # only needed for running the tests
npm run db:seed                 # three demo boards with fixed links
npm run dev                     # app on :3000 and collab server on :1234
```

Open <http://localhost:3000>, or go straight to a seeded board:
<http://localhost:3000/b/demo_roadmap_owner_link>. `npm run db:seed` prints the edit and view links too.

> Re-running `npm run db:seed` resets the demo boards. Close any open demo boards first. Otherwise the
> collab server's in-memory copy can save over the fresh seed when the last person leaves.

### Tests

```bash
npm run lint && npm run typecheck
npm test                        # unit + integration (needs Postgres from db:up)
npx playwright install chromium # first time only
npm run test:e2e                # builds the app, then runs on :3100/:1235 against the test DB
```

## Environment variables

| Variable | Used by | Description |
| --- | --- | --- |
| `DATABASE_URL` | app, collab, seed | Postgres connection string. On Vercel, use Neon's pooled URL. |
| `TEST_DATABASE_URL` | tests | Separate database for tests. Its name must contain `test`. |
| `COLLAB_SECRET` | app, collab | Shared HMAC secret for collab tokens. At least 32 characters (`openssl rand -base64 32`). |
| `COLLAB_PUBLIC_URL` | app | WebSocket URL browsers connect to (`wss://…` in production). |
| `COLLAB_PORT` | collab | Port to listen on (default 1234). `PORT` takes precedence when the host sets it. |
| `COLLAB_HOST` | collab | Interface to bind (default `0.0.0.0`). |
| `COLLAB_ALLOWED_ORIGINS` | collab | Comma-separated allowed `Origin`s. Empty allows any (development only). |
| `COLLAB_REVALIDATE_MS` | collab | How often open sessions are checked for revoked links (default 30000). |

## Deployment

The app deploys to **Vercel** and the collab server to any **container host**. They share only
`DATABASE_URL` and `COLLAB_SECRET`.

1. **Database.** Create a Neon project (or add Neon from the Vercel Marketplace). Run migrations once
   from your machine: `DATABASE_URL="<neon direct url>" npm run db:migrate`.
2. **Collab server.** Deploy `Dockerfile.collab` to Fly.io, Railway or Render with `DATABASE_URL`,
   `COLLAB_SECRET` and `COLLAB_ALLOWED_ORIGINS=https://your-app.vercel.app`. Run **one instance**.
   Step-by-step instructions for each host are in [docs/COLLABORATION.md](docs/COLLABORATION.md).
3. **App on Vercel.** Import the repo; the framework preset is detected automatically. Set
   `DATABASE_URL` (Neon pooled URL), `COLLAB_SECRET` (same value as step 2) and
   `COLLAB_PUBLIC_URL=wss://<your-collab-host>`, then deploy.
4. **Migrations on future deploys.** Run `npm run db:migrate` from CI before promoting, or change
   Vercel's build command to `npm run db:migrate && npm run build`.

Prefer a hosted realtime backend (Liveblocks, Y-Sweet, Tiptap Collab, PartyKit)? See
[docs/COLLABORATION.md → Swapping in a hosted provider](docs/COLLABORATION.md#swapping-in-a-hosted-provider).

## Project structure

```
src/
  app/
    page.tsx                      Landing page + create board + your boards
    b/[token]/                    Board page (share-link resolution, not-found, error)
    api/boards/…                  Route handlers: create, get/delete, links, collab token
  components/
    board/                        Workspace, canvas, toolbar, style panel, share/export, presence
    home/                         Create form, recent boards, role badge
    ui/                           Dialog, toast, avatar, spinner, logo
  hooks/                          useCollabSession, useEditor, usePeers
  lib/
    board/                        Shapes (zod), Y.Doc ops, geometry, renderer, export, text layout, palette
    editor/                       Editor state machine, camera, transforms, clipboard
    collab/                       CollabSession interface, y-websocket implementation, presence
    brand.ts                      Product name and copy
  server/
    boards.ts                     Board and share-link services (all permission checks)
    permissions.ts                Role → capability matrix
    collab-token.ts               Sign/verify collab tokens
    db/                           Drizzle schema, client, migrator
server/collab/                    Self-hosted Yjs server: rooms, protocol, persistence
drizzle/                          SQL migrations
scripts/                          migrate.ts, seed.ts
tests/unit | integration | e2e    Vitest + Playwright suites
docs/COLLABORATION.md             Self-hosting and hosted-provider guide
DECISIONS.md                      Choices made and how to change them
```

## Customizing

- **Brand name and copy:** `src/lib/brand.ts`. **Logo:** `src/components/ui/logo.tsx`.
- **UI colors, radius, shadows:** the CSS variables at the top of `src/app/globals.css`. Every component
  reads these.
- **Canvas palette, stroke widths, font sizes:** `src/lib/board/styles.ts`. These are literal hex
  values so exports look the same everywhere.
- **How shapes look:** `src/lib/board/render.ts`. The screen and the export both use it.
- **Adding a shape type:**
  1. Add a zod schema to `shapes.ts`.
  2. Add a case in `render.ts`.
  3. Add hit-testing in `geometry.ts` if a bounding box isn't enough.
  4. Add a create gesture in `editor.ts`.
  5. Add a toolbar button in `components/board/toolbar.tsx`.
- **Keyboard shortcuts:** `src/components/board/use-board-shortcuts.ts`. Keep the list in
  `shortcuts-dialog.tsx` in sync.
- **Permissions:** `src/server/permissions.ts` (role → actions). All checks go through `assertCan`.
- **Realtime backend:** `src/lib/collab/session.ts` and the collab route. See
  [docs/COLLABORATION.md](docs/COLLABORATION.md).
- **Accounts:** see "No user accounts" in [DECISIONS.md](DECISIONS.md).

## License

Commercial license — see [LICENSE.md](LICENSE.md). Not for redistribution or resale as source code.
