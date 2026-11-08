import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BoardApp } from "@/components/board/board-app";
import { BoardSkeleton } from "@/components/board/board-states";
import { resolveLink } from "@/server/boards";
import { getDb } from "@/server/db/client";

export const metadata: Metadata = {
  title: "Board",
  // Share links are capabilities; keep them out of search engines.
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function BoardPage({ params }: PageProps<"/b/[token]">) {
  return (
    <Suspense fallback={<BoardSkeleton />}>
      <BoardLoader params={params} />
    </Suspense>
  );
}

async function BoardLoader({ params }: { params: PageProps<"/b/[token]">["params"] }) {
  const { token } = await params;
  const resolved = await resolveLink(getDb(), token);
  if (!resolved) notFound();
  return <BoardApp shareToken={token} initialTitle={resolved.board.title} role={resolved.link.role} />;
}
