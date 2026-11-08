import { expect, test } from "@playwright/test";
import { at, createBoard, drag, openBoard, shapes, tool } from "./helpers";

test("two people see each other's shapes, cursors and presence live", async ({ browser, request }) => {
  const links = await createBoard(request, "Pairing");
  const alice = await (await browser.newContext()).newPage();
  const bob = await (await browser.newContext()).newPage();
  await openBoard(alice, links.owner);
  await openBoard(bob, links.edit);

  await expect(alice.getByTestId("presence").getByRole("button")).toHaveCount(2);

  await tool(alice, "Rectangle");
  await drag(alice, [100, 100], [220, 200]);
  await expect(shapes(bob)).toHaveCount(1);

  await tool(bob, "Ellipse");
  await drag(bob, [400, 300], [520, 400]);
  await expect(shapes(alice)).toHaveCount(2);

  const p = await at(bob, 600, 300);
  await bob.mouse.move(p.x, p.y, { steps: 3 });
  await expect(alice.getByTestId("remote-cursor")).toHaveCount(1);

  // Concurrent edits from both sides converge.
  await Promise.all([
    (async () => {
      await tool(alice, "Sticky note");
      await (async () => {
        const q = await at(alice, 700, 150);
        await alice.mouse.click(q.x, q.y);
      })();
      await alice.keyboard.type("From Alice");
      await alice.keyboard.press("Escape");
    })(),
    (async () => {
      await tool(bob, "Sticky note");
      const q = await at(bob, 900, 150);
      await bob.mouse.click(q.x, q.y);
      await bob.keyboard.type("From Bob");
      await bob.keyboard.press("Escape");
    })(),
  ]);
  for (const page of [alice, bob]) {
    await expect(shapes(page)).toHaveCount(4);
    await expect(page.getByTestId("canvas")).toContainText("From Alice");
    await expect(page.getByTestId("canvas")).toContainText("From Bob");
  }
});
