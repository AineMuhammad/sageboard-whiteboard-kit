import type { ShareRole } from "./db/schema";

export type BoardAction =
  | "board:view"
  | "board:edit"
  | "board:delete"
  | "links:list"
  | "links:create"
  | "links:revoke";

const CAPABILITIES: Record<ShareRole, ReadonlySet<BoardAction>> = {
  owner: new Set(["board:view", "board:edit", "board:delete", "links:list", "links:create", "links:revoke"]),
  edit: new Set(["board:view", "board:edit"]),
  view: new Set(["board:view"]),
};

export function can(role: ShareRole, action: BoardAction): boolean {
  return CAPABILITIES[role].has(action);
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function assertCan(role: ShareRole, action: BoardAction): void {
  if (!can(role, action)) throw new HttpError(403, "This link does not allow that action.");
}
