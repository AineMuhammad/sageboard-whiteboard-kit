import { BoardMessage } from "@/components/board/board-states";

export default function BoardNotFound() {
  return (
    <BoardMessage
      title="This link doesn't work"
      body="It may have been revoked by the board owner, or the board was deleted. Ask the owner for a new link."
    />
  );
}
