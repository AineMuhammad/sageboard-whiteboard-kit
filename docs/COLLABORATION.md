# Realtime collaboration: self-hosting and hosted providers

Sageboard syncs boards with [Yjs](https://yjs.dev), a CRDT. Every client holds a full copy of the board
as a `Y.Doc`, and edits made at the same time merge without conflicts. A realtime server relays updates
between clients and saves the document.

The kit ships with its own server (`server/collab`), which speaks the standard
[y-websocket](https://github.com/yjs/y-websocket) protocol. You can run it yourself or replace it with
a hosted Yjs provider.

```
 Browser ──POST /api/boards/:shareToken/collab──▶ Next.js  (checks the share link, signs a 1h token)
    │                                                │
    └──── wss://collab/:boardId?token=… ────▶ Collab server ──▶ Postgres (boards.doc, boards.title)
                                              verifies token, enforces read-only,
                                              re-checks links every 30s
```

## How the bundled server works

| Concern | Where | Notes |
| --- | --- | --- |
| Auth | `src/server/collab-token.ts` | HMAC-SHA256 token `{ boardId, linkId, role, exp }`, signed by Next.js with `COLLAB_SECRET` and verified by the collab server. The two never share sessions. |
| Read-only enforcement | `server/collab/protocol.ts` | Viewers can request the document and share presence. Their sync-step-2 and update messages are dropped on the server, so a modified client still cannot write. |
| Revocation | `server/collab/server.ts` | Every `COLLAB_REVALIDATE_MS` (default 30s) the server checks that each connected share link still exists. Revoked links and deleted boards are disconnected with close code `4403`. |
| Persistence | `server/collab/room.ts`, `persistence.ts` | A board loads from `boards.doc` on first connect. Saves are debounced (1s, at most every 10s) and flushed when the last person leaves or the process gets `SIGTERM`. The title is also copied into `boards.title`. |
| Presence | Yjs awareness | `{ user: { name, color }, cursor, selection, role }`. Remote states are validated with zod in `src/lib/collab/presence.ts`. |
| Health check | `GET /healthz` | Returns `ok`. |

Close codes: `4401` means the token is invalid or expired; the client fetches a new one and reconnects.
`4403` means forbidden or revoked. `4404` means the board was not found. Clients do not retry after
`4403` or `4404`.

## Self-hosting the collab server

The server is a long-running Node process. It needs WebSockets, `DATABASE_URL` (the same database the
app uses) and the same `COLLAB_SECRET` as the app.

> **Run a single instance.** Rooms live in memory, so two instances would each hold a separate copy of
> a board. To scale out, route by board id (sticky sessions on the `/:boardId` path) or move to a
> pub/sub-backed server such as [y-redis](https://github.com/yjs/y-redis) or a hosted provider (see below).
> One small instance comfortably handles hundreds of concurrent boards.

### Docker (any host)

```bash
docker build -f Dockerfile.collab -t sageboard-collab .
docker run -p 1234:1234 \
  -e DATABASE_URL="postgres://…" \
  -e COLLAB_SECRET="same-secret-as-the-app" \
  -e COLLAB_ALLOWED_ORIGINS="https://board.example.com" \
  sageboard-collab
```

### Fly.io

```bash
fly launch --no-deploy --dockerfile Dockerfile.collab --internal-port 1234 --name sageboard-collab
fly secrets set DATABASE_URL="postgres://…" COLLAB_SECRET="…" COLLAB_ALLOWED_ORIGINS="https://board.example.com"
fly scale count 1          # single instance, see the note above
fly deploy
```

In `fly.toml`, set `auto_stop_machines = "off"`. If the machine stops, every open board disconnects.

### Railway or Render

Create a service from this repository with **Dockerfile path** set to `Dockerfile.collab`, add the same
three variables, and set the health check path to `/healthz`. Both platforms set `PORT` for you, and the
server reads it.

### Plain Node (VM, bare metal)

```bash
npm ci --omit=dev
DATABASE_URL=… COLLAB_SECRET=… PORT=1234 npm run start:collab
```

Put it behind a TLS-terminating proxy (Caddy, nginx) that passes WebSocket upgrades. Then set the app's
`COLLAB_PUBLIC_URL` to `wss://collab.example.com`.

### Checklist

1. `COLLAB_SECRET` is identical in the app and the collab server, and is at least 32 characters.
2. `COLLAB_PUBLIC_URL` in the **app** points at the collab server (`wss://` in production).
3. `COLLAB_ALLOWED_ORIGINS` on the **collab server** lists your app's origin.
4. Both use the same `DATABASE_URL`. A direct (non-pooled) Neon URL is fine for the collab server.

## Swapping in a hosted provider

Everything provider-specific sits behind two seams:

- **Server:** `src/app/api/boards/[token]/collab/route.ts` checks the share link and returns a grant.
- **Client:** `src/lib/collab/session.ts` defines the `CollabSession` interface (`doc`, `awareness`,
  status, `retry`, `destroy`). `src/lib/collab/y-websocket-session.ts` is the default implementation.

To switch providers:

1. Add a session implementation next to `y-websocket-session.ts`.
2. Point `createCollabSession` in `session.ts` at it.
3. Make the collab route return that provider's token, keeping the share-link check and role.
4. Map `role` to the provider's read-only permission. **This is the step that enforces view links.**
5. Optionally keep Postgres as the source of truth with the provider's webhooks (see "Keeping Postgres in
   sync" below).

The editor, renderer, undo, presence UI and export only use `Y.Doc` and `Awareness`, so none of them
change.

The examples below show the shape of each integration. Check each provider's current docs for exact
package versions and option names.

### Liveblocks

```ts
// src/lib/collab/liveblocks-session.ts
import { createClient } from "@liveblocks/client";
import { LiveblocksYjsProvider } from "@liveblocks/yjs";

export async function createLiveblocksSession(shareToken: string, doc: Y.Doc): Promise<CollabSession> {
  const client = createClient({
    authEndpoint: () => fetch(`/api/boards/${shareToken}/collab`, { method: "POST" }).then((r) => r.json()),
  });
  const grant = await fetchGrant(shareToken); // for room id + role
  const { room, leave } = client.enterRoom(grant.room);
  const provider = new LiveblocksYjsProvider(room, doc);
  // map provider "sync"/room status events to CollabState, as y-websocket-session.ts does
}
```

On the server, use `@liveblocks/node`. Call `prepareSession(...)` and grant
`session.allow(boardId, role === "view" ? session.READ_ACCESS : session.FULL_ACCESS)`, then return its
`authorize()` body from the collab route.

### Y-Sweet (Jamsocket)

```ts
// collab route (server)
import { DocumentManager } from "@y-sweet/sdk";
const manager = new DocumentManager(process.env.Y_SWEET_CONNECTION_STRING!);
const clientToken = await manager.getOrCreateDocAndToken(board.id, {
  authorization: link.role === "view" ? "read-only" : "full",
});
return Response.json(clientToken);

// session (client)
import { createYjsProvider } from "@y-sweet/client";
const provider = createYjsProvider(doc, grant.room, async () =>
  (await fetch(`/api/boards/${shareToken}/collab`, { method: "POST" })).json(),
);
```

### Tiptap Collaboration / Hocuspocus

Use `HocuspocusProvider({ url, name: boardId, document: doc, token })`. Issue `token` from the collab
route. On a self-hosted Hocuspocus server, verify it in `onAuthenticate` and set
`connection.readOnly = role === "view"`. `verifyCollabToken` from `src/server/collab-token.ts` can be
reused there as-is.

### PartyKit / Cloudflare Durable Objects

`y-partykit` provides a provider and server. In `onConnect`, verify the token with
`verifyCollabToken`. For view links, open the connection with `readOnly: true`.

### Keeping Postgres in sync

Hosted providers store the Yjs document themselves. The app needs Postgres for:

- `boards.title`, shown on the board page before connecting.
- `boards.doc`, used by the seed script and as a backup.

Either subscribe to the provider's "document updated" webhook and call `saveBoardDoc(db, boardId, state,
title)` from a route handler, or treat the provider as the source of truth and drop `boards.doc`. Share
links, permissions and revocation still live in Postgres. Revocation also needs the provider to drop
existing sessions: Liveblocks and Y-Sweet tokens expire, so keep their TTL short.
