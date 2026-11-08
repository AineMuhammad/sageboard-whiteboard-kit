"use client";

import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Spinner } from "@/components/ui/spinner";
import { MAX_TITLE_LENGTH } from "@/lib/board/doc";

export function CreateBoardForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/boards", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: title.trim() || undefined }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Could not create the board.");
      router.push(`/b/${body.ownerToken}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create the board.");
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="w-full max-w-md">
      <label htmlFor="board-title" className="sr-only">
        Board name
      </label>
      <div className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-1.5 shadow-float sm:flex-row">
        <input
          id="board-title"
          name="title"
          className="h-11 min-w-0 flex-1 rounded-xl bg-transparent px-3 text-[15px] text-ink placeholder:text-ink-subtle focus:outline-none"
          placeholder="Name your board (optional)"
          maxLength={MAX_TITLE_LENGTH}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={pending}
        />
        <button type="submit" className="btn-primary h-11 px-5" disabled={pending}>
          {pending ? <Spinner label="Creating board" /> : null}
          {pending ? "Creating…" : "Create a board"}
          {!pending && <ArrowRight className="size-4" aria-hidden />}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
    </form>
  );
}
