import type { Awareness } from "y-protocols/awareness";
import { z } from "zod";

/** Awareness state every client publishes. Remote states are validated: they are untrusted input. */
const presenceSchema = z.object({
  user: z.object({ name: z.string().max(40), color: z.string().regex(/^#[0-9a-fA-F]{6}$/) }),
  cursor: z.object({ x: z.number().finite(), y: z.number().finite() }).nullable().default(null),
  selection: z.array(z.string().max(64)).max(5_000).default([]),
  role: z.enum(["owner", "edit", "view"]).default("view"),
});

export type Presence = z.infer<typeof presenceSchema>;
export interface Peer extends Presence {
  clientId: number;
}

export function readPeers(awareness: Awareness): Peer[] {
  const peers: Peer[] = [];
  awareness.getStates().forEach((raw, clientId) => {
    if (clientId === awareness.clientID) return;
    const parsed = presenceSchema.safeParse(raw);
    if (parsed.success) peers.push({ ...parsed.data, clientId });
  });
  return peers.sort((a, b) => a.clientId - b.clientId);
}
