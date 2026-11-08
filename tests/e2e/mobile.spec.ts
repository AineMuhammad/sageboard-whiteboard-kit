import { expect, test } from "@playwright/test";
import { createBoard, openBoard } from "./helpers";

const noHorizontalScroll = () => document.documentElement.scrollWidth <= window.innerWidth;

test("home page fits a 375px screen", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Create a board" })).toBeVisible();
  expect(await page.evaluate(noHorizontalScroll)).toBe(true);
});

test("board controls fit and work on a 375px screen", async ({ page, request }) => {
  const links = await createBoard(request, "Mobile");
  await openBoard(page, links.owner);
  const toolbar = page.getByRole("toolbar", { name: "Tools" });
  await expect(toolbar).toBeVisible();
  const box = (await toolbar.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(375);
  expect(await page.evaluate(noHorizontalScroll)).toBe(true);

  await toolbar.getByRole("button", { name: /^Sticky note/ }).tap();
  await page.getByTestId("canvas").tap({ position: { x: 180, y: 360 } });
  await expect(page.locator("g[data-shape-id]")).toHaveCount(1);
});
