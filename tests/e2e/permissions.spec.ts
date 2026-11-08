import { expect, test } from "@playwright/test";
import { click, createBoard, drag, openBoard, shapes, tool } from "./helpers";

test("view links are read-only in the UI and at the API", async ({ page, request }) => {
  const links = await createBoard(request, "Read only");
  await openBoard(page, links.view);

  await expect(page.getByRole("toolbar", { name: "Tools" })).toHaveCount(0);
  await expect(page.getByText("View only")).toBeVisible();
  await expect(page.getByTestId("board-title")).toHaveText("Read only");
  await page.keyboard.press("n");
  await click(page, 300, 300);
  await expect(shapes(page)).toHaveCount(0);
  await expect(page.getByTestId("empty-hint")).toContainText("This board is empty");

  for (const token of [links.view, links.edit]) {
    expect((await request.get(`/api/boards/${token}/links`)).status()).toBe(403);
    expect((await request.post(`/api/boards/${token}/links`, { data: { role: "edit" } })).status()).toBe(403);
    expect((await request.delete(`/api/boards/${token}`)).status()).toBe(403);
  }
});

test("viewers see edits live but cannot change anything", async ({ browser, request }) => {
  const links = await createBoard(request);
  const owner = await (await browser.newContext()).newPage();
  const viewer = await (await browser.newContext()).newPage();
  await openBoard(owner, links.owner);
  await openBoard(viewer, links.view);

  await tool(owner, "Rectangle");
  await drag(owner, [100, 100], [220, 200]);
  await expect(shapes(viewer)).toHaveCount(1);

  // Dragging and deleting as a viewer has no effect anywhere.
  await drag(viewer, [150, 150], [400, 400]);
  await viewer.keyboard.press("Delete");
  await expect(shapes(owner)).toHaveCount(1);
  const x = await owner.locator("g[data-shape-id] rect").first().getAttribute("x");
  await viewer.waitForTimeout(500);
  expect(await owner.locator("g[data-shape-id] rect").first().getAttribute("x")).toBe(x);
});

test("owner can create and revoke links; revoked links stop working, even mid-session", async ({ browser, page, request }) => {
  const links = await createBoard(request, "Sharing");
  const guest = await (await browser.newContext()).newPage();
  await openBoard(guest, links.edit);
  await openBoard(page, links.owner);

  await page.getByRole("button", { name: "Share" }).click();
  const dialog = page.getByRole("dialog", { name: "Share this board" });
  await expect(dialog.getByLabel("Can edit link", { exact: true })).toHaveCount(1);
  await dialog.getByRole("button", { name: "New link" }).last().click();
  await expect(dialog.getByLabel("View only link", { exact: true })).toHaveCount(2);

  await dialog.getByRole("button", { name: "Revoke can edit link" }).click();
  await expect(dialog.getByText("No edit links")).toBeVisible();

  // The guest's open session is cut off by the collab server's revalidation.
  await expect(guest.getByRole("heading", { name: "You no longer have access" })).toBeVisible({ timeout: 15_000 });
  await guest.reload();
  await expect(guest.getByRole("heading", { name: "This link doesn't work" })).toBeVisible();
});

test("owner can delete the board", async ({ page, request }) => {
  const links = await createBoard(request, "Delete me");
  await openBoard(page, links.owner);
  await page.getByRole("button", { name: "Share" }).click();
  await page.getByRole("button", { name: "Delete board" }).click();
  await page.getByRole("button", { name: "Delete forever" }).click();
  await expect(page).toHaveURL("/");
  expect((await request.get(`/api/boards/${links.edit}`)).status()).toBe(404);
});
