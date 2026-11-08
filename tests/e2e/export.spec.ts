import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { click, createBoard, drag, openBoard, tool } from "./helpers";

async function exportAs(page: Page, label: "PNG image" | "SVG vector", selectionOnly = false) {
  await page.getByRole("button", { name: "Export board" }).click();
  if (selectionOnly) await page.getByLabel("Selection only").check();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: new RegExp(label) }).click();
  const file = await download;
  return { name: file.suggestedFilename(), data: await readFile((await file.path())!) };
}

test.beforeEach(async ({ page, request }) => {
  const links = await createBoard(request, "Export Test");
  await openBoard(page, links.owner);
  await tool(page, "Rectangle");
  await drag(page, [100, 100], [300, 200]);
  await tool(page, "Sticky note");
  await click(page, 500, 300);
  await page.keyboard.type("Exported note");
  await page.keyboard.press("Escape");
});

test("exports a valid SVG containing every shape", async ({ page }) => {
  const { name, data } = await exportAs(page, "SVG vector");
  expect(name).toBe("export-test.svg");
  const svg = data.toString("utf8");
  expect(svg).toMatch(/^<\?xml/);
  expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
  expect(svg.match(/data-shape-id=/g)).toHaveLength(2);
  // The sticky text may wrap onto two <tspan> lines.
  expect(svg).toContain(">Exported");
  expect(svg).toContain("note<");
});

test("exports a 2x PNG sized to the content", async ({ page }) => {
  const { name, data } = await exportAs(page, "PNG image");
  expect(name).toBe("export-test.png");
  expect(data.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  const width = data.readUInt32BE(16);
  const height = data.readUInt32BE(20);
  // Content spans ≈ 500×300 world units plus padding, exported at 2×.
  expect(width).toBeGreaterThan(1000);
  expect(width).toBeLessThan(1400);
  expect(height).toBeGreaterThan(600);
  expect(height).toBeLessThan(900);
});

test("exports only the selection when asked", async ({ page }) => {
  await page.keyboard.press("Escape");
  await click(page, 200, 150);
  const { data } = await exportAs(page, "SVG vector", true);
  expect(data.toString("utf8").match(/data-shape-id=/g)).toHaveLength(1);
});
