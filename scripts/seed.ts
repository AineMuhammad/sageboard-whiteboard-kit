import "dotenv/config";
import { inArray } from "drizzle-orm";
import * as Y from "yjs";
import { addShapes, setTitle } from "../src/lib/board/doc";
import { normalizePen } from "../src/lib/board/geometry";
import type { ColorName, Shape } from "../src/lib/board/shapes";
import { approximateMeasure } from "../src/lib/board/text-layout";
import { textHeight } from "../src/lib/editor/transform";
import { createDb } from "../src/server/db/client";
import { boards, shareLinks } from "../src/server/db/schema";

/**
 * Seeds three demo boards with fixed ids and share tokens so the links in the README always
 * work locally. Re-running the script resets the demo boards and leaves other boards alone.
 * The fixed tokens are for local demos only — real boards get random tokens.
 */

interface DemoBoard {
  id: string;
  slug: string;
  title: string;
  shapes: Shape[];
}

let counter = 0;
const nextId = (prefix: string) => `${prefix}-${(++counter).toString(36)}`;
let z = 0;

function sticky(x: number, y: number, text: string, color: ColorName = "butter"): Shape {
  return { id: nextId("sticky"), type: "sticky", x, y, w: 200, h: 200, z: ++z, color, text };
}

function heading(x: number, y: number, text: string, size: "s" | "m" | "l" = "l", w = 360): Shape {
  return {
    id: nextId("text"),
    type: "text",
    x,
    y,
    w,
    h: textHeight(text, w, size, approximateMeasure),
    z: ++z,
    color: "ink",
    size,
    text,
  };
}

function box(
  type: "rect" | "ellipse",
  x: number,
  y: number,
  w: number,
  h: number,
  text: string,
  color: ColorName = "sage",
  fill: "none" | "tint" | "solid" = "tint",
): Shape {
  return { id: nextId(type), type, x, y, w, h, z: ++z, color, text, fill, size: "m" };
}

function arrow(from: Shape, to: Shape, color: ColorName = "ink"): Shape {
  if (from.type === "arrow" || to.type === "arrow") throw new Error("Arrows connect boxed shapes");
  return {
    id: nextId("arrow"),
    type: "arrow",
    z: ++z,
    color,
    size: "m",
    start: { x: from.x + from.w / 2, y: from.y + from.h / 2, bind: from.id },
    end: { x: to.x + to.w / 2, y: to.y + to.h / 2, bind: to.id },
  };
}

function scribble(cx: number, cy: number, rx: number, ry: number, color: ColorName): Shape {
  const points = Array.from({ length: 65 }, (_, i) => {
    const t = (i / 64) * Math.PI * 2.15;
    // A slowly drifting radius reads as a hand-drawn loop rather than a perfect ellipse.
    const wobble = 1 + Math.sin(t * 1.5) * 0.04 + i * 0.0006;
    return { x: cx + Math.cos(t) * rx * wobble, y: cy + Math.sin(t) * ry * wobble };
  });
  return { id: nextId("pen"), type: "pen", z: ++z, color, size: "m", ...normalizePen(points) };
}

function roadmapBoard(): DemoBoard {
  const shapes: Shape[] = [heading(0, -120, "Q3 Product Roadmap", "l", 640)];
  const columns: Array<{ title: string; color: ColorName; items: string[] }> = [
    {
      title: "Now",
      color: "sage",
      items: ["Real-time cursors for all plans", "Faster board load (< 1s p95)", "Export to PNG & SVG"],
    },
    {
      title: "Next",
      color: "sky",
      items: ["Comments on shapes", "Templates gallery", "Board version history"],
    },
    {
      title: "Later",
      color: "lavender",
      items: ["Offline mode", "Embeds (Figma, Loom)", "Public API & webhooks"],
    },
  ];
  columns.forEach((column, c) => {
    const x = c * 280;
    shapes.push(box("rect", x - 20, -20, 240, 780, "", column.color, "none"));
    shapes.push(heading(x, 0, column.title, "m", 200));
    column.items.forEach((item, i) => shapes.push(sticky(x, 70 + i * 225, item, i === 0 ? "butter" : column.color)));
  });
  const launch = box("ellipse", -10, 840, 220, 130, "Public launch — Sept 30", "clay", "tint");
  shapes.push(launch);
  shapes.push(arrow(shapes.find((s) => s.type === "sticky" && s.text.startsWith("Export"))!, launch, "clay"));
  shapes.push(scribble(100, 170, 122, 112, "clay"));
  shapes.push(heading(660, -104, "Owner: Priya · Reviewed every Monday", "s", 200));
  return { id: "00000000-0000-4000-8000-000000000001", slug: "roadmap", title: "Q3 Product Roadmap", shapes };
}

function journeyBoard(): DemoBoard {
  const steps = ["Landing page", "Sign up", "Verify email", "Create first board", "Invite teammates"];
  const shapes: Shape[] = [heading(0, -140, "New user onboarding journey", "l", 760)];
  const stepShapes = steps.map((label, i) =>
    box("rect", i * 260, 0, 190, 100, label, i === 3 ? "sage" : "ink", i === 3 ? "solid" : "tint"),
  );
  shapes.push(...stepShapes);
  for (let i = 0; i < stepShapes.length - 1; i++) shapes.push(arrow(stepShapes[i], stepShapes[i + 1]));

  const insights: Array<[number, string, ColorName]> = [
    [1, "38% drop off here — Google sign-in would help", "rose"],
    [2, "Users miss the email. Add a resend button + magic link", "butter"],
    [3, "Aha moment: first sticky placed within 60s", "sage"],
    [4, "Invite step feels optional. Show presence avatars early", "sky"],
  ];
  for (const [step, text, color] of insights) {
    const note = sticky(step * 260 - 5, 190, text, color);
    shapes.push(note, arrow(note, stepShapes[step], "olive"));
  }
  shapes.push(box("ellipse", 760, 460, 240, 130, "Goal: 60% activation", "clay", "none"));
  return { id: "00000000-0000-4000-8000-000000000002", slug: "journey", title: "Onboarding Journey", shapes };
}

function retroBoard(): DemoBoard {
  const shapes: Shape[] = [heading(0, -120, "Sprint 42 Retro", "l", 520)];
  const columns: Array<{ title: string; color: ColorName; notes: string[] }> = [
    { title: "Went well 🌿", color: "sage", notes: ["Shipped export a week early", "Pairing on the CRDT bug", "Zero P1 incidents"] },
    { title: "To improve", color: "clay", notes: ["PR reviews sat for 2+ days", "Flaky e2e test on CI", "Too many meetings on Wed"] },
    { title: "Action items", color: "sky", notes: ["Review SLA: 24h — Sam", "Quarantine flaky test — Ana", "No-meeting Wednesdays — all"] },
  ];
  columns.forEach((column, c) => {
    const x = c * 300;
    shapes.push(heading(x, 0, column.title, "m", 260));
    column.notes.forEach((note, i) => shapes.push(sticky(x + (i % 2) * 12, 70 + i * 220, note, column.color)));
  });
  return { id: "00000000-0000-4000-8000-000000000003", slug: "retro", title: "Sprint 42 Retro", shapes };
}

function encodeBoard(board: DemoBoard): Uint8Array {
  const doc = new Y.Doc();
  setTitle(doc, board.title);
  addShapes(doc, board.shapes);
  return Y.encodeStateAsUpdate(doc);
}

export const DEMO_BOARDS = [roadmapBoard(), journeyBoard(), retroBoard()];

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  const db = createDb(url, { max: 1 });
  try {
    await db.transaction(async (tx) => {
      await tx.delete(boards).where(inArray(boards.id, DEMO_BOARDS.map((b) => b.id)));
      for (const board of DEMO_BOARDS) {
        await tx.insert(boards).values({ id: board.id, title: board.title, doc: encodeBoard(board) });
        await tx.insert(shareLinks).values(
          (["owner", "edit", "view"] as const).map((role) => ({
            boardId: board.id,
            role,
            token: `demo_${board.slug}_${role}_link`,
          })),
        );
      }
    });
    const base = process.env.APP_URL ?? "http://localhost:3000";
    console.log("Seeded demo boards:\n");
    for (const board of DEMO_BOARDS) {
      console.log(`  ${board.title}`);
      for (const role of ["owner", "edit", "view"]) console.log(`    ${role.padEnd(5)} ${base}/b/demo_${board.slug}_${role}_link`);
    }
  } finally {
    await db.$client.end();
  }
}

if (process.argv[1]?.endsWith("seed.ts")) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
