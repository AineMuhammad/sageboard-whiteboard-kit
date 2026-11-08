"use client";

import { Check } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Avatar } from "@/components/ui/avatar";
import type { Peer } from "@/lib/collab/presence";
import type { Editor } from "@/lib/editor/editor";
import { PRESENCE_COLORS, type Identity } from "@/lib/identity";
import { Popover } from "./popover";

const MAX_VISIBLE = 3;

export function PresenceList({
  editor,
  peers,
  identity,
  onIdentityChange,
}: {
  editor: Editor;
  peers: Peer[];
  identity: Identity;
  onIdentityChange: (identity: Identity) => void;
}) {
  const visible = peers.slice(0, MAX_VISIBLE);
  const hidden = peers.slice(MAX_VISIBLE);

  return (
    <div className="flex items-center" aria-label={`${peers.length + 1} people on this board`} data-testid="presence">
      <ul className="flex items-center -space-x-1.5">
        {visible.map((peer) => (
          <li key={peer.clientId} className={hiddenOnMobile(peer, visible)}>
            <button
              type="button"
              className="rounded-full"
              onClick={() => peer.cursor && editor.centerOn(peer.cursor)}
              aria-label={`${peer.user.name}${peer.role === "view" ? " (viewing)" : ""}${peer.cursor ? ". Jump to their cursor" : ""}`}
              data-tip={`${peer.user.name}${peer.role === "view" ? " · viewing" : ""}`}
            >
              <Avatar name={peer.user.name} color={peer.user.color} />
            </button>
          </li>
        ))}
        {hidden.length > 0 && (
          <li>
            <span
              className="inline-flex size-8 items-center justify-center rounded-full bg-surface-muted text-xs font-semibold text-ink-muted ring-2 ring-surface"
              data-tip={hidden.map((p) => p.user.name).join(", ")}
            >
              +{hidden.length}
            </span>
          </li>
        )}
      </ul>
      <Popover
        label={`You: ${identity.name}. Edit your name and color`}
        tip="You"
        trigger={<Avatar name={identity.name} color={identity.color} />}
        triggerClassName={`rounded-full ${peers.length ? "ml-1.5" : ""}`}
        align="right"
      >
        {(close) => <IdentityForm identity={identity} onSave={(i) => (onIdentityChange(i), close())} />}
      </Popover>
    </div>
  );
}

/** On narrow screens only the first collaborator is shown next to your own avatar. */
function hiddenOnMobile(peer: Peer, visible: Peer[]): string {
  return visible.indexOf(peer) > 0 ? "hidden sm:block" : "";
}

function IdentityForm({ identity, onSave }: { identity: Identity; onSave: (identity: Identity) => void }) {
  const [name, setName] = useState(identity.name);
  const [color, setColor] = useState(identity.color);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) onSave({ name: name.trim(), color });
  };
  return (
    <form onSubmit={submit} className="w-64 space-y-3">
      <div>
        <label htmlFor="display-name" className="mb-1.5 block text-xs font-medium text-ink-muted">
          Your name
        </label>
        <input id="display-name" className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} autoFocus />
      </div>
      <fieldset>
        <legend className="mb-1.5 text-xs font-medium text-ink-muted">Cursor color</legend>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Cursor color">
          {PRESENCE_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={c === color}
              aria-label={`Color ${c}`}
              onClick={() => setColor(c)}
              className="flex size-7 items-center justify-center rounded-full text-white"
              style={{ backgroundColor: c }}
            >
              {c === color && <Check className="size-3.5" aria-hidden />}
            </button>
          ))}
        </div>
      </fieldset>
      <button type="submit" className="btn-primary h-9 w-full" disabled={!name.trim()}>
        Save
      </button>
    </form>
  );
}
