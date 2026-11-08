import { expect, type APIRequestContext, type Page } from "@playwright/test";

export interface BoardLinks {
  owner: string;
  edit: string;
  view: string;
  editLinkId: string;
  viewLinkId: string;
}

/** Creates a board through the public API and returns its share tokens. */
export async function createBoard(request: APIRequestContext, title = "E2E board"): Promise<BoardLinks> {
  const created = await request.post("/api/boards", { data: { title } });
  expect(created.status()).toBe(201);
  const { ownerToken } = await created.json();
  const { links } = await (await request.get(`/api/boards/${ownerToken}/links`)).json();
  const edit = links.find((l: { role: string }) => l.role === "edit");
  const view = links.find((l: { role: string }) => l.role === "view");
  return { owner: ownerToken, edit: edit.token, view: view.token, editLinkId: edit.id, viewLinkId: view.id };
}

export async function openBoard(page: Page, token: string) {
  await page.goto(`/b/${token}`);
  await expect(page.getByTestId("canvas")).toBeVisible({ timeout: 20_000 });
}

export const shapes = (page: Page) => page.locator("[data-testid=canvas] g[data-shape-id]");

/** Absolute page coordinates for a point relative to the canvas's top-left corner. */
export async function at(page: Page, x: number, y: number) {
  const box = (await page.getByTestId("canvas").boundingBox())!;
  return { x: box.x + x, y: box.y + y };
}

export async function drag(page: Page, from: [number, number], to: [number, number]) {
  const a = await at(page, ...from);
  const b = await at(page, ...to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 });
  await page.mouse.move(b.x, b.y, { steps: 4 });
  await page.mouse.up();
}

export async function click(page: Page, x: number, y: number) {
  const p = await at(page, x, y);
  await page.mouse.click(p.x, p.y);
}

export async function tool(page: Page, name: string) {
  await page.getByRole("toolbar", { name: "Tools" }).getByRole("button", { name: new RegExp(`^${name}`) }).click();
}

export const mod = process.platform === "darwin" ? "Meta" : "Control";
