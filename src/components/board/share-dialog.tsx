"use client";

import { Check, Copy, Eye, PencilLine, Plus, RotateCw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";
import { forgetBoard } from "@/lib/recent-boards";
import type { PublicLink } from "@/server/boards";

type LoadState = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; links: PublicLink[] };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { ...init, headers: { "content-type": "application/json", ...init?.headers } });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? "Request failed. Please try again.");
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

const shareUrl = (token: string) => `${window.location.origin}/b/${token}`;

export function ShareDialog({ onClose, shareToken }: { onClose: () => void; shareToken: string }) {
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [creating, setCreating] = useState<"edit" | "view" | null>(null);
  const toast = useToast();
  const base = `/api/boards/${encodeURIComponent(shareToken)}`;

  const fetchLinks = useCallback(
    () =>
      api<{ links: PublicLink[] }>(`${base}/links`).then(
        ({ links }) => setState({ kind: "ready", links }),
        (e: Error) => setState({ kind: "error", message: e.message }),
      ),
    [base],
  );

  // The dialog is mounted when opened, so this loads a fresh list every time it opens.
  useEffect(() => {
    void fetchLinks();
  }, [fetchLinks]);

  const retry = () => {
    setState({ kind: "loading" });
    void fetchLinks();
  };

  async function create(role: "edit" | "view") {
    setCreating(role);
    try {
      const { link } = await api<{ link: PublicLink }>(`${base}/links`, { method: "POST", body: JSON.stringify({ role }) });
      setState((s) => (s.kind === "ready" ? { kind: "ready", links: [...s.links, link] } : s));
      await navigator.clipboard?.writeText(shareUrl(link.token)).catch(() => {});
      toast(`New ${role === "edit" ? "edit" : "view-only"} link copied`);
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setCreating(null);
    }
  }

  async function revoke(link: PublicLink) {
    try {
      await api(`${base}/links/${link.id}`, { method: "DELETE" });
      setState((s) => (s.kind === "ready" ? { kind: "ready", links: s.links.filter((l) => l.id !== link.id) } : s));
      toast("Link revoked — anyone using it loses access");
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  const links = state.kind === "ready" ? state.links : [];
  const owner = links.find((l) => l.role === "owner");

  return (
    <Dialog open onClose={onClose} title="Share this board" description="Anyone with a link can open the board with that link's access.">
      {state.kind === "loading" && (
        <div className="space-y-2" aria-busy="true" aria-label="Loading links">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-xl bg-surface-muted" />
          ))}
        </div>
      )}

      {state.kind === "error" && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
          {state.message}
          <button type="button" className="btn-secondary h-8 px-3" onClick={retry}>
            <RotateCw className="size-3.5" aria-hidden /> Retry
          </button>
        </div>
      )}

      {state.kind === "ready" && (
        <div className="space-y-5">
          <LinkGroup
            title="Can edit"
            icon={<PencilLine className="size-4" />}
            links={links.filter((l) => l.role === "edit")}
            emptyText="No edit links. Create one to invite collaborators."
            onRevoke={revoke}
            onCreate={() => create("edit")}
            creating={creating === "edit"}
          />
          <LinkGroup
            title="View only"
            icon={<Eye className="size-4" />}
            links={links.filter((l) => l.role === "view")}
            emptyText="No view links. Create one to share a read-only board."
            onRevoke={revoke}
            onCreate={() => create("view")}
            creating={creating === "view"}
          />
          {owner && (
            <div className="rounded-xl bg-warning-soft px-4 py-3">
              <p className="text-sm font-medium text-warning-ink">Your owner link</p>
              <p className="mt-0.5 text-xs text-warning-ink/90">It can manage links and delete the board — keep it private.</p>
              <div className="mt-2">
                <CopyField value={shareUrl(owner.token)} label="Owner link" />
              </div>
            </div>
          )}
          <DeleteBoard base={base} shareToken={shareToken} />
        </div>
      )}
    </Dialog>
  );
}

function LinkGroup(props: {
  title: string;
  icon: React.ReactNode;
  links: PublicLink[];
  emptyText: string;
  onRevoke: (link: PublicLink) => void;
  onCreate: () => void;
  creating: boolean;
}) {
  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-medium">
          <span className="text-brand" aria-hidden>
            {props.icon}
          </span>
          {props.title}
        </h3>
        <button type="button" className="btn-ghost h-8 px-2.5 text-xs" onClick={props.onCreate} disabled={props.creating}>
          {props.creating ? <Spinner className="size-3.5" /> : <Plus className="size-3.5" aria-hidden />}
          New link
        </button>
      </div>
      {props.links.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line-strong px-3 py-3 text-sm text-ink-muted">{props.emptyText}</p>
      ) : (
        <ul className="space-y-2">
          {props.links.map((link) => (
            <li key={link.id} className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <CopyField value={shareUrl(link.token)} label={`${props.title} link`} />
              </div>
              <button
                type="button"
                className="icon-btn hover:bg-danger-soft hover:text-danger"
                onClick={() => props.onRevoke(link)}
                aria-label={`Revoke ${props.title.toLowerCase()} link`}
                data-tip="Revoke"
              >
                <Trash2 className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function CopyField({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1_600);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="flex items-center gap-1 rounded-xl border border-line bg-surface-muted p-1 pl-3">
      <input
        readOnly
        value={value}
        aria-label={label}
        onFocus={(e) => e.target.select()}
        className="min-w-0 flex-1 truncate bg-transparent text-xs text-ink-muted focus:outline-none"
      />
      <button type="button" className="btn-secondary h-8 shrink-0 rounded-lg px-2.5 text-xs" onClick={copy}>
        {copied ? <Check className="size-3.5 text-brand" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

function DeleteBoard({ base, shareToken }: { base: string; shareToken: string }) {
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const router = useRouter();
  const toast = useToast();

  async function remove() {
    setPending(true);
    try {
      await api(base, { method: "DELETE" });
      forgetBoard(shareToken);
      router.push("/");
    } catch (e) {
      toast((e as Error).message, "error");
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-ink-muted">{confirming ? "This permanently deletes the board for everyone." : "Delete this board and all its links."}</p>
      <div className="flex gap-2">
        {confirming && (
          <button type="button" className="btn-ghost h-9" onClick={() => setConfirming(false)} disabled={pending}>
            Cancel
          </button>
        )}
        <button type="button" className="btn-danger h-9" onClick={confirming ? remove : () => setConfirming(true)} disabled={pending}>
          {pending ? <Spinner /> : <Trash2 className="size-4" aria-hidden />}
          {confirming ? "Delete forever" : "Delete board"}
        </button>
      </div>
    </div>
  );
}
