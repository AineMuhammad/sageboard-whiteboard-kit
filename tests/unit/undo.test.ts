import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import { addShapes, createUndoManager, readShape, readShapes, updateShapes } from "@/lib/board/doc";
import { connect, rect } from "./helpers";

describe("per-user undo/redo", () => {
  it("only undoes the local user's changes, leaving collaborators' edits intact", () => {
    const alice = new Y.Doc();
    const bob = new Y.Doc();
    connect(alice, bob);
    const aliceUndo = createUndoManager(alice);
    const bobUndo = createUndoManager(bob);

    addShapes(alice, [rect("alice-shape")]);
    aliceUndo.stopCapturing();
    addShapes(bob, [rect("bob-shape")]);
    bobUndo.stopCapturing();

    aliceUndo.undo();
    expect(readShapes(alice).map((s) => s.id)).toEqual(["bob-shape"]);
    expect(readShapes(bob).map((s) => s.id)).toEqual(["bob-shape"]);
    expect(bobUndo.canUndo()).toBe(true);

    aliceUndo.redo();
    expect(readShapes(bob).map((s) => s.id).sort()).toEqual(["alice-shape", "bob-shape"]);
  });

  it("undoes a field edit without reverting a collaborator's later edit to another field", () => {
    const alice = new Y.Doc();
    const bob = new Y.Doc();
    connect(alice, bob);
    addShapes(alice, [rect("r1", { x: 0, color: "ink" })]);
    const aliceUndo = createUndoManager(alice);

    updateShapes(alice, [{ id: "r1", patch: { x: 200 } }]);
    updateShapes(bob, [{ id: "r1", patch: { color: "rose" } }]);
    aliceUndo.undo();

    expect(readShape(bob, "r1")).toMatchObject({ x: 0, color: "rose" });
  });

  it("groups changes between stopCapturing() calls into one undo step", () => {
    const doc = new Y.Doc();
    const undo = createUndoManager(doc);
    addShapes(doc, [rect("r1")]);
    // A drag writes many intermediate positions; it should undo in one step.
    for (let x = 1; x <= 10; x++) updateShapes(doc, [{ id: "r1", patch: { x } }]);
    undo.stopCapturing();
    updateShapes(doc, [{ id: "r1", patch: { color: "sage" } }]);

    undo.undo();
    expect(readShape(doc, "r1")).toMatchObject({ x: 10, color: "ink" });
    undo.undo();
    expect(readShape(doc, "r1")).toBeUndefined();
  });
});
