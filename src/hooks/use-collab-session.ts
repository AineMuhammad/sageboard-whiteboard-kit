"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createCollabSession, GrantError, type CollabSession, type CollabState } from "@/lib/collab/session";

const IDLE: CollabState = { status: "connecting", synced: false, role: null };
const noopSubscribe = () => () => {};

export function useCollabSession(shareToken: string) {
  const [session, setSession] = useState<CollabSession | null>(null);
  const [failure, setFailure] = useState<"revoked" | "error" | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let created: CollabSession | null = null;
    createCollabSession(shareToken)
      .then((s) => {
        if (cancelled) return s.destroy();
        created = s;
        setFailure(null);
        setSession(s);
      })
      .catch((error) => {
        if (!cancelled) setFailure(error instanceof GrantError && error.status === 404 ? "revoked" : "error");
      });
    return () => {
      cancelled = true;
      created?.destroy();
      setSession(null);
    };
  }, [shareToken, attempt]);

  const state = useSyncExternalStore(
    session?.subscribe ?? noopSubscribe,
    () => session?.getState() ?? IDLE,
    () => IDLE,
  );
  const retry = () => (session ? session.retry() : setAttempt((n) => n + 1));
  return { session, state: failure ? { ...state, status: failure } : state, retry };
}
