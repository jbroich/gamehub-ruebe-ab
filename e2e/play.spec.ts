import { expect, test, type Page } from "@playwright/test";
import type { ServerMessage } from "../src/shared/messages.ts";

/** Presses the first option of every question until all pages show a heading. */
async function answerUntil(pages: Page[], heading: RegExp): Promise<void> {
  const reachHeading = async (page: Page) => {
    if (await page.getByRole("heading", { name: heading }).isVisible()) {
      return true;
    }
    // Without a question, the key does nothing.
    await page.keyboard.press("1");
    return false;
  };
  await expect
    .poll(() => Promise.all(pages.map(reachHeading)), {
      intervals: [100],
      timeout: 240_000,
    })
    .toEqual(pages.map(() => true));
}

/** Listens to the server. Returns on which pads it last saw the figures. */
function listenForPads(page: Page): () => string | undefined {
  let pads: string | undefined;
  page.on("websocket", (socket) => {
    socket.on("framereceived", ({ payload }) => {
      const message = JSON.parse(String(payload)) as ServerMessage;
      if (message.type !== "VIEW" || !("board" in message.view.phase)) return;
      const { figures } = message.view.phase.board;
      pads = figures.map(({ pad }) => pad).join(" ");
    });
  });
  return () => pads;
}

/** Where the figures in the scene stand, once all of them have arrived. */
const findStandings = (page: Page) =>
  page.locator(".signs").getAttribute("data-standings");

const widthOf = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth);

test("two players go from the waiting room to the result", async ({
  browser,
}) => {
  // Half a minute with the faster pace of the pipeline, minutes without it.
  test.setTimeout(300_000);
  // Separate cookies, like two people on their own devices.
  const phone = { viewport: { width: 360, height: 740 } };
  const mia = await (await browser.newContext()).newPage();
  const jonas = await (await browser.newContext(phone)).newPage();
  const padsOf = new Map(
    [mia, jonas].map((page) => [page, listenForPads(page)]),
  );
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
  expect(await widthOf(jonas)).toBeLessThanOrEqual(360);

  await mia.getByRole("radio", { name: "Baron" }).click();
  await expect(jonas.getByRole("radio", { name: "Baron" })).toBeDisabled();
  const knarz = jonas.getByRole("radio", { name: "Knarz" });
  await knarz.focus();
  await jonas.keyboard.press("Space");
  await expect(knarz).toBeChecked();
  await expect(mia.getByRole("radio", { name: "Knarz" })).toBeDisabled();
  await mia.getByRole("radio", { name: "5 kurz" }).click();
  await expect(jonas.getByRole("status")).toContainText("5 Runden");

  await start.focus();
  await mia.keyboard.press("Enter");
  const question = "Welcher Würfel darf es sein?";
  for (const page of [mia, jonas]) {
    await expect(page.getByRole("heading", { name: question })).toBeVisible();
  }
  expect(await widthOf(jonas)).toBeLessThanOrEqual(360);

  // Mia uses the number of the option, Jonas goes there with the tab key.
  const secondDie = mia.getByRole("button", { name: /^2 ?Die \d/ });
  const picked = /Die (\d)/.exec(await secondDie.innerText())?.[1];
  await mia.keyboard.press("2");
  await expect(mia.getByRole("heading", { name: question })).toBeHidden();
  // A reload leads back into the running game, with the question still open.
  await jonas.reload();
  await expect(jonas.getByRole("heading", { name: question })).toBeVisible();
  await jonas.keyboard.press("Tab");
  await jonas.keyboard.press("Enter");
  await expect(mia.getByRole("log")).toContainText(
    new RegExp(`Gewürfelt: .*Mia ${picked}`),
  );

  await answerUntil([mia, jonas], /^Runde [2-5] von 5$/);
  // Now everybody thinks about the dice. The scene has to show the same as the
  // server knows, however slowly this computer draws it.
  for (const page of [mia, jonas]) {
    await expect
      .poll(
        async () => {
          const standings = await findStandings(page);
          return standings !== "" && standings === padsOf.get(page)?.();
        },
        { timeout: 60_000 },
      )
      .toBe(true);
  }
  expect(padsOf.get(mia)?.()).not.toBe("0 0 0 0");
  expect(await widthOf(jonas)).toBeLessThanOrEqual(360);

  await answerUntil([mia, jonas], /^Feierabend!$/);
  for (const page of [mia, jonas]) {
    await expect(page.getByRole("listitem")).toHaveCount(4);
    for (const name of ["Mia", "Jonas"]) {
      await expect(
        page.getByRole("listitem").filter({ hasText: `. ${name}` }),
      ).toHaveCount(1);
    }
  }

  // Leads to the lobby directly, because the hub soon removes the game.
  const lobby = jonas.getByRole("link", { name: "Zurück zur Lobby" });
  await expect(lobby).toHaveAttribute("href", "http://localhost:8081/");
  await lobby.click();
  await expect(jonas).toHaveTitle("Mock hub");
  expect(errors).toEqual([]);
});
