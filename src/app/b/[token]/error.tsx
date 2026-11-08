"use client";

import { BoardMessage } from "@/components/board/board-states";

export default function BoardError({ reset }: { error: Error; reset: () => void }) {
  return (
    <BoardMessage
      title="We couldn't open this board"
      body="Something went wrong while loading it. Check your connection and try again."
      action={{ label: "Try again", onClick: reset }}
    />
  );
}
