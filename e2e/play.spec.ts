import { expect, test, type Page } from "@playwright/test";

/** Where on the plane which color is as long as nobody moved. */
const starts = {
  mia: { x: 236, y: 256, color: "201,138,58" },
  jonas: { x: 620, y: 448, color: "229,52,28" },
};

async function isAtStart(page: Page, player: keyof typeof starts) {
  const { x, y, color } = starts[player];
  const plane = page.getByRole("img", { name: "Spielfläche" });
  const pixel = await plane.evaluate(
    (canvas: HTMLCanvasElement, { x, y }) =>
      canvas.getContext("2d")?.getImageData(x, y, 1, 1).data.slice(0, 3).join(),
    { x, y },
  );
  return pixel === color;
}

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
      // The mock hub has no icon, which its own page reports as an error.
      const isOurs = !message
        .location()
        .url.startsWith("http://localhost:8081");
      if (message.type() === "error" && isOurs) errors.push(message.text());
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
    await expect.poll(() => isAtStart(page, "mia")).toBe(true);
  }
  await mia.keyboard.down("d");
  for (const page of [mia, jonas]) {
    await expect.poll(() => isAtStart(page, "mia")).toBe(false);
  }
  await mia.keyboard.up("d");
  // A reload leads back into the running game, where nobody starts over.
  await mia.reload();
  await expect.poll(() => isAtStart(mia, "jonas")).toBe(true);
  expect(await isAtStart(mia, "mia")).toBe(false);
  for (const page of [mia, jonas]) {
    await expect(page.getByRole("heading")).toHaveText("Feierabend!", {
      timeout: 30_000,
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
