import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import type * as Y from "yjs";

/** Message types of the y-websocket wire protocol. */
export const MESSAGE_SYNC = 0;
export const MESSAGE_AWARENESS = 1;
export const MESSAGE_QUERY_AWARENESS = 3;

export interface ProtocolTarget {
  doc: Y.Doc;
  awareness: awarenessProtocol.Awareness;
}

export interface MessageResult {
  /** Reply to send back to the sender, if any. */
  reply: Uint8Array | null;
  /** True when a document write was dropped because the sender may not edit. */
  rejectedWrite: boolean;
}

/**
 * Handles one incoming message. Read-only connections may request the document (sync step 1) and
 * share presence, but their sync step 2 and update messages are dropped, so a viewer can never
 * change the board — even with a modified client.
 */
export function handleMessage(
  target: ProtocolTarget,
  data: Uint8Array,
  options: { canWrite: boolean; origin: unknown },
): MessageResult {
  const decoder = decoding.createDecoder(data);
  const encoder = encoding.createEncoder();
  const type = decoding.readVarUint(decoder);

  switch (type) {
    case MESSAGE_SYNC: {
      encoding.writeVarUint(encoder, MESSAGE_SYNC);
      const syncType = decoding.peekVarUint(decoder);
      if (!options.canWrite && syncType !== syncProtocol.messageYjsSyncStep1) {
        return { reply: null, rejectedWrite: true };
      }
      syncProtocol.readSyncMessage(decoder, encoder, target.doc, options.origin);
      // Only step 1 produces a reply (step 2); otherwise the encoder holds just the type byte.
      return { reply: encoding.length(encoder) > 1 ? encoding.toUint8Array(encoder) : null, rejectedWrite: false };
    }
    case MESSAGE_AWARENESS: {
      awarenessProtocol.applyAwarenessUpdate(target.awareness, decoding.readVarUint8Array(decoder), options.origin);
      return { reply: null, rejectedWrite: false };
    }
    case MESSAGE_QUERY_AWARENESS: {
      return { reply: encodeAwareness(target.awareness, [...target.awareness.getStates().keys()]), rejectedWrite: false };
    }
    default:
      return { reply: null, rejectedWrite: false };
  }
}

export function encodeSyncStep1(doc: Y.Doc): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, MESSAGE_SYNC);
  syncProtocol.writeSyncStep1(encoder, doc);
  return encoding.toUint8Array(encoder);
}

export function encodeUpdate(update: Uint8Array): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, MESSAGE_SYNC);
  syncProtocol.writeUpdate(encoder, update);
  return encoding.toUint8Array(encoder);
}

export function encodeAwareness(awareness: awarenessProtocol.Awareness, clients: number[]): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, MESSAGE_AWARENESS);
  encoding.writeVarUint8Array(encoder, awarenessProtocol.encodeAwarenessUpdate(awareness, clients));
  return encoding.toUint8Array(encoder);
}
