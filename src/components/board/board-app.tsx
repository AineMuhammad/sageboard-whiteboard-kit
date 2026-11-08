"use client";

import { ToastProvider } from "@/components/ui/toast";
import { useCollabSession } from "@/hooks/use-collab-session";
import type { ShareRole } from "@/server/db/schema";
import { BoardMessage, BoardSkeleton } from "./board-states";
import { Workspace } from "./workspace";

interface BoardAppProps {
  shareToken: string;
  initialTitle: string;
  role: ShareRole;
}

/** Connects to the board's realtime session and shows the right state until the doc has loaded. */
export function BoardApp({ shareToken, initialTitle, role }: BoardAppProps) {
  const { session, state, retry } = useCollabSession(shareToken);

  if (state.status === "revoked") {
    return (
      <BoardMessage
        title="You no longer have access"
        body="The share link you used was revoked, or the board was deleted. Ask the owner for a new link."
      />
    );
  }
  if (!session || !state.synced) {
    if (state.status === "error") {
      return (
        <BoardMessage
          title="Can't reach the collaboration server"
          body="The board couldn't connect. If you're running locally, make sure the collab server is running (npm run dev starts it)."
          action={{ label: "Try again", onClick: retry }}
        />
      );
    }
    return <BoardSkeleton label="Connecting…" />;
  }

  return (
    <ToastProvider>
      <Workspace
        session={session}
        status={state.status}
        role={state.role ?? role}
        shareToken={shareToken}
        initialTitle={initialTitle}
        onRetry={retry}
      />
    </ToastProvider>
  );
}
