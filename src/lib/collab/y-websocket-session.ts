import { WebsocketProvider } from "y-websocket";
import type * as Y from "yjs";
import { fetchGrant, GrantError, type CollabSession, type CollabState } from "./session";

const CLOSE_INVALID_TOKEN = 4401;
const CLOSE_FORBIDDEN = 4403;
const CLOSE_NOT_FOUND = 4404;
/** Refresh the collab token this long before it expires. */
const REFRESH_MARGIN_MS = 5 * 60 * 1000;

/** Session backed by the self-hosted y-websocket server in server/collab. */
export async function createWebsocketSession(shareToken: string, doc: Y.Doc): Promise<CollabSession> {
  const grant = await fetchGrant(shareToken);
  const listeners = new Set<() => void>();
  let state: CollabState = { status: "connecting", synced: false, role: grant.role };
  let everConnected = false;
  let refreshTimer: ReturnType<typeof setTimeout> | undefined;
  let destroyed = false;

  const setState = (patch: Partial<CollabState>) => {
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
  };

  const provider = new WebsocketProvider(grant.url, grant.room, doc, {
    params: { token: grant.token },
    // Tabs must sync through the server so read-only enforcement cannot be bypassed locally.
    disableBc: true,
  });

  const scheduleRefresh = (expiresAt: number) => {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => void refreshToken(), Math.max(10_000, expiresAt - Date.now() - REFRESH_MARGIN_MS));
  };

  async function refreshToken(reconnect = false): Promise<void> {
    try {
      const next = await fetchGrant(shareToken);
      if (destroyed) return;
      provider.params = { token: next.token };
      scheduleRefresh(next.expiresAt);
      if (reconnect) provider.connect();
    } catch (error) {
      if (destroyed) return;
      if (error instanceof GrantError && error.status === 404) {
        provider.disconnect();
        setState({ status: "revoked" });
      } else {
        // Network trouble: try again shortly.
        refreshTimer = setTimeout(() => void refreshToken(reconnect), 5_000);
      }
    }
  }
  scheduleRefresh(grant.expiresAt);

  provider.on("status", ({ status }) => {
    if (status === "connected") {
      everConnected = true;
      if (state.synced) setState({ status: "online" });
    } else if (status === "disconnected" && state.status !== "revoked" && state.status !== "error") {
      setState({ status: everConnected ? "reconnecting" : "connecting" });
    }
  });
  provider.on("sync", (isSynced: boolean) => {
    if (isSynced) setState({ synced: true, status: "online" });
  });
  provider.on("connection-close", (event) => {
    if (!event) return;
    if (event.code === CLOSE_INVALID_TOKEN) void refreshToken(true);
    else if (event.code === CLOSE_FORBIDDEN || event.code === CLOSE_NOT_FOUND) setState({ status: "revoked" });
  });
  // After a few failed attempts on first load, surface an error instead of an endless spinner.
  const firstConnectTimeout = setTimeout(() => {
    if (!everConnected && !destroyed) setState({ status: "error" });
  }, 10_000);

  return {
    doc,
    awareness: provider.awareness,
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    retry() {
      setState({ status: everConnected ? "reconnecting" : "connecting" });
      void refreshToken(true);
    },
    destroy() {
      destroyed = true;
      clearTimeout(refreshTimer);
      clearTimeout(firstConnectTimeout);
      provider.destroy();
      doc.destroy();
      listeners.clear();
    },
  };
}
