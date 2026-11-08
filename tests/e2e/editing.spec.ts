import { expect, test } from "@playwright/test";
import { click, createBoard, drag, mod, openBoard, shapes, tool } from "./helpers";

test.beforeEach(async ({ page, request }) => {
  const links = await createBoard(request, "Editing");
  await openBoard(page, links.owner);
});

test("draws every shape type", async ({ page }) => {
  await tool(page, "Sticky note");
  await click(page, 200, 200);
  await page.keyboard.type("Hello sticky");
  await page.keyboard.press("Escape");

  await tool(page, "Rectangle");
  await drag(page, [400, 150], [560, 260]);
  await tool(page, "Ellipse");
  await drag(page, [700, 150], [860, 260]);
  await tool(page, "Pen");
  await drag(page, [300, 450], [420, 520]);
  await tool(page, "Text");
  await click(page, 600, 450);
  await page.keyboard.type("A text label");
  await page.keyboard.press("Escape");

  await expect(shapes(page)).toHaveCount(5);
  await expect(page.getByTestId("canvas")).toContainText("Hello sticky");
  await expect(page.getByTestId("canvas")).toContainText("A text label");
  await expect(page.getByTestId("empty-hint")).toHaveCount(0);
});

test("arrows attach to shapes and follow them when moved", async ({ page }) => {
  await tool(page, "Rectangle");
  await drag(page, [150, 150], [300, 250]);
  await tool(page, "Rectangle");
  await drag(page, [600, 150], [750, 250]);
  await tool(page, "Arrow");
  await drag(page, [225, 200], [675, 200]);
  await expect(shapes(page)).toHaveCount(3);

  const arrowPath = page.locator("g[data-shape-id] path").first();
  const before = await arrowPath.getAttribute("d");
  // Move the second rectangle down; the bound arrow must re-route.
  await page.keyboard.press("Escape");
  await drag(page, [700, 230], [700, 430]);
  await expect.poll(() => arrowPath.getAttribute("d")).not.toBe(before);
});

test("selects, moves, resizes, multi-selects and deletes", async ({ page }) => {
  await tool(page, "Rectangle");
  await drag(page, [100, 100], [200, 200]);
  await tool(page, "Ellipse");
  await drag(page, [400, 100], [500, 200]);
  const rect = page.locator("g[data-shape-id] rect").first();
  const startY = Number(await rect.getAttribute("y"));

  // Move the rectangle down by 200px (zoom is 100% on a new board).
  await page.keyboard.press("Escape");
  await drag(page, [150, 150], [250, 350]);
  await expect.poll(async () => Number(await rect.getAttribute("y"))).toBe(startY + 200);
  const movedY = startY + 200;

  // Resize using the south-east handle of the selection.
  await drag(page, [300, 400], [340, 440]);
  await expect.poll(async () => Number(await rect.getAttribute("width"))).toBe(140);
  expect(Number(await rect.getAttribute("y"))).toBe(movedY);

  // Marquee-select both, then delete.
  await drag(page, [40, 80], [600, 480]);
  await expect(page.getByTestId("style-panel")).toBeVisible();
  await page.keyboard.press("Delete");
  await expect(shapes(page)).toHaveCount(0);
});

test("undo and redo only revert your own steps", async ({ page }) => {
  await tool(page, "Rectangle");
  await drag(page, [100, 100], [200, 200]);
  await tool(page, "Ellipse");
  await drag(page, [400, 100], [500, 200]);
  await expect(shapes(page)).toHaveCount(2);

  await page.keyboard.press(`${mod}+z`);
  await expect(shapes(page)).toHaveCount(1);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(shapes(page)).toHaveCount(0);
  await page.keyboard.press(`${mod}+Shift+z`);
  await expect(shapes(page)).toHaveCount(1);
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(shapes(page)).toHaveCount(2);
});

test("copy, paste and duplicate", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await tool(page, "Sticky note");
  await click(page, 200, 200);
  await page.keyboard.type("Copy me");
  await page.keyboard.press("Escape");
  await page.getByTestId("canvas").focus();

  await page.keyboard.press(`${mod}+c`);
  await page.keyboard.press(`${mod}+v`);
  await expect(shapes(page)).toHaveCount(2);
  await page.keyboard.press(`${mod}+d`);
  await expect(shapes(page)).toHaveCount(3);
  await expect(page.getByTestId("canvas").getByText("Copy me")).toHaveCount(3);
});

test("persists the board across reloads", async ({ page }) => {
  await tool(page, "Sticky note");
  await click(page, 300, 300);
  await page.keyboard.type("Saved to Postgres");
  await page.keyboard.press("Escape");
  await page.getByTestId("board-title").fill("Renamed board");
  await page.getByTestId("board-title").press("Enter");

  // The collab server debounces saves by ~1s and flushes when the last client leaves.
  await page.waitForTimeout(1_500);
  await page.reload();
  // Wrapped lines render as separate <tspan>s, so match a single word.
  await expect(page.getByTestId("canvas")).toContainText("Postgres", { timeout: 20_000 });
  await expect(page.getByTestId("board-title")).toHaveValue("Renamed board");
});
