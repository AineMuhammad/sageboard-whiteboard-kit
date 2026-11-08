"use client";

import { BoardMessage } from "@/components/board/board-states";

export default function RootError({ reset }: { error: Error; reset: () => void }) {
  return (
    <BoardMessage
      title="Something went wrong"
      body="An unexpected error occurred. Please try again."
      action={{ label: "Try again", onClick: reset }}
    />
  );
}
