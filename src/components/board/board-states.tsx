"use client";

import { RotateCw } from "lucide-react";
import Link from "next/link";
import { LogoMark } from "@/components/ui/logo";
import { Spinner } from "@/components/ui/spinner";

/** Shown while the server resolves the share link. Mirrors the board chrome to avoid layout shift. */
export function BoardSkeleton({ label = "Loading board…" }: { label?: string }) {
  return (
    <div className="fixed inset-0 bg-canvas bg-[radial-gradient(var(--canvas-dot)_1px,transparent_1px)] [background-size:24px_24px]">
      <div className="panel absolute left-3 top-3 flex h-12 w-64 items-center gap-3 px-3">
        <LogoMark />
        <div className="h-3 w-32 animate-pulse rounded-full bg-surface-hover" />
      </div>
      <div className="panel absolute bottom-3 left-1/2 h-12 w-80 max-w-[calc(100%-1.5rem)] -translate-x-1/2" />
      <div className="absolute inset-0 flex items-center justify-center" role="status">
        <div className="panel flex items-center gap-2.5 px-4 py-3 text-sm text-ink-muted">
          <Spinner />
          {label}
        </div>
      </div>
    </div>
  );
}

interface BoardMessageProps {
  title: string;
  body: string;
  action?: { label: string; onClick: () => void };
}

export function BoardMessage({ title, body, action }: BoardMessageProps) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <div className="panel w-full max-w-md p-8 text-center">
        <LogoMark className="mx-auto mb-5 size-10" />
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-muted">{body}</p>
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          {action && (
            <button type="button" className="btn-primary" onClick={action.onClick}>
              <RotateCw className="size-4" aria-hidden />
              {action.label}
            </button>
          )}
          <Link href="/" className="btn-secondary">
            Go to home
          </Link>
        </div>
      </div>
    </main>
  );
}
