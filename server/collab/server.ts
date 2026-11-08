import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { WebSocketServer, type WebSocket } from "ws";
import { z } from "zod";
import { can } from "../../src/server/permissions";
import { verifyCollabToken } from "../../src/server/collab-token";
import type { Persistence } from "./persistence";
import { Room, type Peer } from "./room";

/**
 * Close codes. 4400–4499 tell the y-websocket client not to retry; 4401 is handled by the app,
 * which fetches a fresh token and reconnects.
 */
export const CLOSE_INVALID_TOKEN = 4401;
export const CLOSE_FORBIDDEN = 4403;
export const CLOSE_NOT_FOUND = 4404;

export interface CollabServerOptions {
  secret: string;
  persistence: Persistence;
  port?: number;
  host?: string;
  /** Allowed Origin headers. Empty allows any origin. */
  allowedOrigins?: string[];
  /** How often to re-check that connected share links have not been revoked. */
  revalidateIntervalMs?: number;
  log?: (message: string, error?: unknown) => void;
}

export interface CollabServer {
  server: Server;
  port: number;
  /** Number of rooms currently loaded in memory. */
  roomCount(): number;
  close(): Promise<void>;
}

const MAX_MESSAGE_BYTES = 10 * 1024 * 1024;
const HEARTBEAT_MS = 30_000;
const boardIdSchema = z.uuid();

export async function createCollabServer(options: CollabServerOptions): Promise<CollabServer> {
  const log = options.log ?? ((message, error) => console.error(`[collab] ${message}`, error ?? ""));
  const rooms = new Map<string, Promise<Room>>();
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES });
  const alive = new WeakSet<WebSocket>();

  const server = createServer((req, res) => {
    if (req.url === "/healthz") {
      res.writeHead(200, { "content-type": "text/plain" }).end("ok");
      return;
    }
    res.writeHead(404, { "content-type": "text/plain" }).end("Not found");
  });

  function getRoom(boardId: string): Promise<Room | null> {
    let pending = rooms.get(boardId);
    if (!pending) {
      pending = (async () => {
        const state = await options.persistence.load(boardId);
        if (state === undefined) throw new BoardMissingError();
        const room = new Room(boardId, options.persistence, log);
        room.load(state);
        return room;
      })();
      rooms.set(boardId, pending);
      pending.catch(() => rooms.delete(boardId));
    }
    return pending.catch((error) => {
      if (!(error instanceof BoardMissingError)) log(`Failed to load board ${boardId}`, error);
      return null;
    });
  }

  async function releaseRoom(room: Room): Promise<void> {
    if (room.size > 0) return;
    await room.flush();
    // Someone may have joined while the final save was in flight.
    if (room.size > 0 || (await rooms.get(room.boardId)) !== room) return;
    rooms.delete(room.boardId);
    room.destroy();
  }

  server.on("upgrade", (req, socket, head) => {
    const origin = req.headers.origin;
    if (options.allowedOrigins?.length && (!origin || !options.allowedOrigins.includes(origin))) {
      socket.end("HTTP/1.1 403 Forbidden\r\n\r\n");
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => void accept(ws, req));
  });

  async function accept(ws: WebSocket, req: IncomingMessage): Promise<void> {
    ws.binaryType = "arraybuffer";
    // Buffer messages that arrive while the room is loading.
    const queued: Uint8Array[] = [];
    const onEarlyMessage = (data: ArrayBuffer) => queued.push(new Uint8Array(data));
    ws.on("message", onEarlyMessage);

    const url = new URL(req.url ?? "/", "http://collab.local");
    const boardId = decodeURIComponent(url.pathname.slice(1));
    const verified = verifyCollabToken(url.searchParams.get("token") ?? "", options.secret);
    if (!verified.ok) return ws.close(CLOSE_INVALID_TOKEN, verified.reason);
    if (!boardIdSchema.safeParse(boardId).success || verified.claims.boardId !== boardId) {
      return ws.close(CLOSE_FORBIDDEN, "Token is not valid for this board");
    }
    const { claims } = verified;

    const room = await getRoom(boardId);
    if (!room) return ws.close(CLOSE_NOT_FOUND, "Board not found");
    if (ws.readyState !== ws.OPEN) return void releaseRoom(room);

    const peer: Peer = {
      linkId: claims.linkId,
      canWrite: can(claims.role, "board:edit"),
      send: (data) => {
        if (ws.readyState === ws.OPEN) ws.send(data, (error) => error && ws.terminate());
      },
      close: (code, reason) => ws.close(code, reason),
    };

    ws.off("message", onEarlyMessage);
    ws.on("message", (data: ArrayBuffer) => room.receive(peer, new Uint8Array(data)));
    ws.on("close", () => {
      room.leave(peer);
      void releaseRoom(room);
    });
    alive.add(ws);
    ws.on("pong", () => alive.add(ws));

    room.join(peer);
    for (const message of queued) room.receive(peer, message);
  }

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!alive.has(ws)) {
        ws.terminate();
        continue;
      }
      alive.delete(ws);
      ws.ping();
    }
  }, HEARTBEAT_MS);

  // Revoked links and deleted boards lose access within one interval, even mid-session.
  const revalidate = setInterval(() => void revalidateRooms(), options.revalidateIntervalMs ?? 30_000);
  async function revalidateRooms(): Promise<void> {
    for (const pending of rooms.values()) {
      const room = await pending.catch(() => null);
      if (!room || room.size === 0) continue;
      try {
        const active = await options.persistence.activeLinks(room.linkIds);
        room.closePeers((peer) => !active.has(peer.linkId), CLOSE_FORBIDDEN, "Share link revoked");
      } catch (error) {
        log("Failed to revalidate share links", error);
      }
    }
  }

  await new Promise<void>((resolve) => server.listen(options.port ?? 0, options.host, resolve));
  const port = (server.address() as AddressInfo).port;

  return {
    server,
    port,
    roomCount: () => rooms.size,
    async close() {
      clearInterval(heartbeat);
      clearInterval(revalidate);
      for (const ws of wss.clients) ws.close(1001, "Server shutting down");
      const loaded = await Promise.all([...rooms.values()].map((p) => p.catch(() => null)));
      await Promise.all(loaded.map((room) => room?.flush()));
      loaded.forEach((room) => room?.destroy());
      rooms.clear();
      wss.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

class BoardMissingError extends Error {}
