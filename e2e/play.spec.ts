import { expect, test } from "@playwright/test";

test("two players go from the waiting room to the result", async ({
  browser,
}) => {
  // Separate cookies, like two people on their own devices.
  const phone = { viewport: { width: 360, height: 740 } };
  const mia = await (await browser.newContext()).newPage();
  const jonas = await (await browser.newContext(phone)).newPage();
  const errors: string[] = [];
  for (const page of [mia, jonas]) {
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
  }

  await mia.goto("/play/1");
  await expect(mia.getByRole("heading")).toHaveText("Halt die Kresse!");
  // The one-time code must not stay in the address bar.
  expect(mia.url()).not.toContain("ticket");
  const start = mia.getByRole("button", { name: "Spiel starten" });
  await expect(start).toBeDisabled();

  await jonas.goto("/play/2");
  await expect(jonas.getByRole("status")).toContainText("startet gleich");
  // Coming back works without a new code.
  await jonas.reload();
  await expect(jonas.getByText("(du)")).toBeVisible();
  const width = await jonas.evaluate(() => document.body.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);

  await start.focus();
  await mia.keyboard.press("Enter");
  await expect(jonas.getByRole("heading")).toHaveText(/wärmt sich auf/);
  for (const page of [mia, jonas]) {
    await expect(page.getByRole("heading")).toHaveText("Feierabend!", {
      timeout: 15_000,
    });
    await expect(page.getByRole("listitem")).toHaveCount(2);
  }

  // Leads to the lobby directly, because the hub soon removes the game.
  const lobby = jonas.getByRole("link", { name: "Zurück zur Lobby" });
  await expect(lobby).toHaveAttribute("href", "http://localhost:8081/");
  await lobby.click();
  await expect(jonas).toHaveTitle("Mock hub");
  expect(errors).toEqual([]);
});
