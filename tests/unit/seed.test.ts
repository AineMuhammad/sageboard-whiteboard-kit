import { describe, expect, it } from "vitest";
import { shapeSchema } from "@/lib/board/shapes";
import { shareTokenSchema } from "@/server/boards";
import { DEMO_BOARDS } from "../../scripts/seed";

describe("seed data", () => {
  it("contains only valid shapes, with arrows bound to shapes on the same board", () => {
    for (const board of DEMO_BOARDS) {
      const ids = new Set(board.shapes.map((s) => s.id));
      for (const shape of board.shapes) {
        expect(shapeSchema.safeParse(shape).success).toBe(true);
        if (shape.type === "arrow") {
          for (const end of [shape.start, shape.end]) if (end.bind) expect(ids.has(end.bind)).toBe(true);
        }
      }
    }
  });

  it("uses demo tokens that pass share-link validation", () => {
    for (const board of DEMO_BOARDS) {
      for (const role of ["owner", "edit", "view"]) {
        expect(shareTokenSchema.safeParse(`demo_${board.slug}_${role}_link`).success).toBe(true);
      }
    }
  });
});
