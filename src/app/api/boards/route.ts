import { createBoard, createBoardSchema } from "@/server/boards";
import { getDb } from "@/server/db/client";
import { handle, parseBody } from "@/server/http";

/** Creates a board. Anyone can create one; the response holds the owner link token. */
export async function POST(request: Request) {
  return handle(async () => {
    const input = await parseBody(request, createBoardSchema);
    const board = await createBoard(getDb(), input);
    return Response.json(board, { status: 201 });
  });
}
