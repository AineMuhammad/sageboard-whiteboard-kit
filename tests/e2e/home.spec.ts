import { expect, test } from "@playwright/test";

test("creates a board from the home page and lists it under your boards", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("infinite");
  await expect(page.getByText("No boards yet")).toBeVisible();

  await page.getByLabel("Board name").fill("Team offsite");
  await page.getByRole("button", { name: "Create a board" }).click();

  await expect(page).toHaveURL(/\/b\/[A-Za-z0-9_-]{16,}/);
  await expect(page.getByTestId("board-title")).toHaveValue("Team offsite", { timeout: 20_000 });
  await expect(page.getByTestId("empty-hint")).toContainText("Your canvas is ready");
  await expect(page.getByRole("button", { name: "Share" })).toBeVisible();

  await page.goto("/");
  const recent = page.getByRole("link", { name: /Team offsite/ });
  await expect(recent).toBeVisible();
  await expect(recent).toContainText("Owner");
});

test("shows a friendly page for unknown links", async ({ page }) => {
  await page.goto("/b/this_link_does_not_exist_123");
  await expect(page.getByRole("heading", { name: "This link doesn't work" })).toBeVisible();
});
