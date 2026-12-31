import { expect, test, type Locator, type Page } from "@playwright/test";
import type { ServerMessage } from "../src/shared/messages.ts";
import { startPrivateGame } from "./private-game.ts";

const phone = { viewport: { width: 360, height: 740 } };
const question = "Welcher Würfel darf es sein?";

/** For pages that draw the scene, which keeps a slow computer busy. */
const slowPage = { timeout: 60_000 };

/**
 * Presses the first option of every question until all goals are to be seen. A
 * page whose goal is reached does nothing more.
 */
async function answerUntil(pages: Page[], goals: Locator[]): Promise<void> {
  const reachGoals = async () => {
    const reached: Page[] = [];
    for (const goal of goals) {
      if (await goal.isVisible()) reached.push(goal.page());
    }
    if (reached.length === goals.length) return true;
    const others = pages.filter((page) => !reached.includes(page));
    // Without a question or an explanation, the keys do nothing.
    await Promise.all(
      others.map(async (page) => {
        await page.keyboard.press("1");
        await page.keyboard.press("Enter");
      }),
    );
    return false;
  };
  await expect
    .poll(reachGoals, { intervals: [100], timeout: 360_000 })
    .toBe(true);
}

const findHeading = (page: Page, name: RegExp | string) =>
  page.getByRole("heading", { name });

/** Listens to the server. */
function listen(page: Page) {
  const heard = {
    /** On which pads the figures are. */
    pads: undefined as string | undefined,
    /** The dice that somebody picked, by the number of the figure. */
    dice: new Map<number, number>(),
  };
  page.on("websocket", (socket) => {
    socket.on("framereceived", ({ payload }) => {
      const message = JSON.parse(String(payload)) as ServerMessage;
      if (message.type !== "VIEW" || !("board" in message.view.phase)) return;
      const { figures } = message.view.phase.board;
      heard.pads = figures.map(({ pad }) => pad).join(" ");
      for (const event of message.events) {
        if (event.type === "PICKED") heard.dice.set(event.figure, event.die);
      }
    });
  });
  return heard;
}

/**
 * The scene has to show the same as the server knows, however slowly this
 * computer draws it. Works whenever the board waits for somebody, because
 * nothing moves until they decide or their time is up.
 */
async function expectSceneToMatch(
  page: Page,
  heard: ReturnType<typeof listen>,
): Promise<void> {
  const compare = async () => {
    // Empty until all figures have arrived.
    const standings = await page
      .locator(".signs")
      .getAttribute("data-standings");
    return standings !== "" && standings === heard.pads;
  };
  await expect.poll(compare, { timeout: 90_000 }).toBe(true);
}

/**
 * From the next load on, the page shows the game with nothing but HTML, like a
 * browser without WebGL 2. The pipeline has no graphics card, and drawing the
 * board for a whole session would take it ten minutes.
 */
async function takeGraphicsAway(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const { getContext } = HTMLCanvasElement.prototype;
    Object.assign(HTMLCanvasElement.prototype, {
      getContext(this: HTMLCanvasElement, type: string, settings: unknown) {
        if (type === "webgl2") return null;
        return getContext.call(this, type, settings);
      },
    });
  });
}

/** What the player gets for this option of the first question. */
async function readDie(page: Page, option: number): Promise<number> {
  const name = new RegExp(`^${option} ?Die \\d`);
  const text = await page.getByRole("button", { name }).innerText();
  return Number(/Die (\d)/.exec(text)?.[1]);
}

const widthOf = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth);

test("two players go from the waiting room to the result", async ({
  browser,
}) => {
  test.setTimeout(420_000);
  // Separate cookies, like two people on their own devices.
  const mia = await (await browser.newContext()).newPage();
  const jonas = await (await browser.newContext(phone)).newPage();
  const heard = listen(mia);
  // The phone plays the whole game without the scene. So it hears everything in
  // time, while a page that draws may lose its connection and miss something.
  const heardOnPhone = listen(jonas);
  await takeGraphicsAway(jonas);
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
  await expect(mia.getByRole("heading")).toHaveText("Auf die Kresse!");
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
  // Nobody here needs time to read.
  await mia.getByRole("radio", { name: "Flott" }).click();
  await expect(jonas.getByRole("status")).toContainText("flott");

  await start.focus();
  await mia.keyboard.press("Enter");
  // It begins as soon as both have read what it is about.
  await jonas.getByRole("button", { name: "Bereit!" }).click();
  await expect(jonas.getByText("Mia liest noch.")).toBeVisible();
  await mia.keyboard.press("Enter");
  // Everybody gets a turf, and then the lot decides who begins. As soon as it is
  // up to Mia, the dice wait a while for her. Jonas sees that and what she may
  // choose from, and that he is next, unless he was the first one.
  await answerUntil([jonas], [jonas.getByText("Mia überlegt")]);
  const offer = jonas.getByRole("region", { name: "Mia: Welcher Würfel?" });
  await expect(offer.getByRole("listitem")).toHaveCount(2);
  await expect(offer.getByRole("button")).toHaveCount(0);
  const cards = jonas.getByRole("list", { name: "Wer wann dran ist" });
  const starter = await cards.getByRole("listitem").first().innerText();
  await expect(jonas.getByText("Danach bist du dran!")).toBeVisible({
    visible: !starter.includes("Jonas"),
  });
  await expect(findHeading(jonas, question)).toBeHidden();
  const current = cards.locator("[aria-current]");
  await expect(current).toContainText("Mia");
  expect(await widthOf(jonas)).toBeLessThanOrEqual(360);

  // Mia draws the scene, so nobody knows whether they answer in time.
  await expect(findHeading(mia, /^Runde 1 von 5$/)).toBeVisible(slowPage);
  await answerUntil([mia], [findHeading(jonas, question)]);
  await expect(current).toContainText("Jonas");
  // A reload leads back into the running game, with the question still open.
  await jonas.reload();
  await expect(findHeading(jonas, question)).toBeVisible();
  const firstDie = await readDie(jonas, 1);
  heardOnPhone.dice.clear();
  await jonas.keyboard.press("Tab");
  await jonas.keyboard.press("Enter");
  await expect.poll(() => heardOnPhone.dice.get(1), slowPage).toBe(firstDie);

  const nextRound = /^Runde [2-5] von 5$/;
  await answerUntil(
    [mia, jonas],
    [findHeading(mia, nextRound), findHeading(jonas, nextRound)],
  );
  await expectSceneToMatch(mia, heard);
  expect(heard.pads).not.toBe("0 0 0 0");
  expect(await widthOf(jonas)).toBeLessThanOrEqual(360);

  // The first round proved the scene, the other ones are about the game.
  await takeGraphicsAway(mia);
  await mia.reload();
  // Whoever knows the number of an option does not need to go there.
  await answerUntil([mia, jonas], [findHeading(jonas, question)]);
  const secondDie = await readDie(jonas, 2);
  heardOnPhone.dice.clear();
  await jonas.keyboard.press("2");
  await expect.poll(() => heardOnPhone.dice.get(1)).toBe(secondDie);

  await answerUntil(
    [mia, jonas],
    [findHeading(mia, "Feierabend!"), findHeading(jonas, "Feierabend!")],
  );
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

test("six people play a round", async ({ browser }) => {
  test.setTimeout(180_000);
  const names = ["Mia", "Jonas", "Lena", "Tom", "Ida", "Paul"];
  const game = await startPrivateGame(names);
  try {
    const mia = await (await browser.newContext()).newPage();
    const jonas = await (await browser.newContext(phone)).newPage();
    const heard = listen(mia);
    const errors: string[] = [];
    for (const [player, page] of [mia, jonas].entries()) {
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(game.addressFor(player));
    }
    // Without a graphics card, six pages would draw for minutes.
    await Promise.all([2, 3, 4, 5].map(game.joinWithoutPage));
    await mia.getByRole("radio", { name: "Kolben" }).click();
    await jonas.getByRole("radio", { name: "Locke" }).click();
    await expect(mia.getByRole("listitem")).toHaveCount(6);
    await mia.getByRole("radio", { name: "Flott" }).click();
    await mia.getByRole("button", { name: "Spiel starten" }).click();

    for (const page of [mia, jonas]) {
      await expect(findHeading(page, /^Runde \d von/)).toBeVisible(slowPage);
      const cards = page.getByRole("list", { name: "Wer wann dran ist" });
      await expect(cards.getByRole("listitem")).toHaveCount(6);
      for (const name of names) await expect(cards).toContainText(name);
      await expect(page.locator(".name")).toHaveCount(6, slowPage);
    }
    expect(await widthOf(jonas)).toBeLessThanOrEqual(360);

    // The board does not wait for slow pages, so it may be a later round.
    const nextRound = /^Runde [2-8] von/;
    await answerUntil(
      [mia, jonas],
      [findHeading(mia, nextRound), findHeading(jonas, nextRound)],
    );
    await expectSceneToMatch(mia, heard);
    expect(heard.pads?.split(" ")).toHaveLength(6);
    expect(await widthOf(jonas)).toBeLessThanOrEqual(360);
    expect(errors).toEqual([]);
  } finally {
    await game.close();
  }
});
