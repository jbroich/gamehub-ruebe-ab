import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  test as base,
  expect,
  type LaunchOptions,
  type Page,
  type TestInfo,
} from "@playwright/test";
import react from "@vitejs/plugin-react";
import { createServer } from "vite";
import { softwareRendering } from "./scene/browser.ts";
import type { Difference } from "./scene/compare-images.ts";
import { examples } from "./scene/examples/list.ts";
import type { LookName } from "./scene/look.ts";
import { watchGraphics } from "./scene/watch-graphics.ts";
import { minigames } from "../src/server/minigames/list.ts";

const folder = fileURLToPath(new URL("scene/", import.meta.url));

/** Until a scene is built and drawn on a computer without a graphics card. */
const slowScene = { timeout: 60_000 };

/** These tests need neither the server nor the hub, only Vite. */
const test = base.extend<
  object,
  { launchOptions: LaunchOptions; address: string }
>({
  launchOptions: [
    async ({ launchOptions }, use) => {
      const args = [...(launchOptions.args ?? []), ...softwareRendering];
      await use({ ...launchOptions, args });
    },
    { scope: "worker" },
  ],
  address: [
    // Playwright reads from this pattern which fixtures are needed: none.
    async ({}, use) => {
      const server = await createServer({
        configFile: false,
        root: folder,
        plugins: [react()],
        // Whoever changes a file during the tests must not reload their pages.
        server: { port: 0, fs: { allow: ["../.."] }, watch: null },
        logLevel: "error",
      });
      await server.listen();
      await use(server.resolvedUrls?.local[0] ?? "");
      await server.close();
    },
    { scope: "worker" },
  ],
});

// The pipeline draws without a graphics card, and its computers differ a lot in
// speed. The whole session gets no second chance: its game runs already.
test.describe.configure({ retries: process.env["CI"] ? 1 : 0 });

/**
 * The approved look as numbers. The differences left today are a few outlines
 * that the first prototype forgot, see `Baker`. Whoever changes the look on purpose
 * needs the approval of the owner and a new reference image.
 */
const tolerance = { share: 0.001, worstTileShare: 0.2, average: 0.15 };

const readReference = async (name: string) => {
  const file = await readFile(`${folder}${name}.webp`);
  return `data:image/webp;base64,${file.toString("base64")}`;
};

/** Also keeps the picture and the numbers for whoever wants to know more. */
async function expectSameLook(
  { difference, picture }: { difference: Difference; picture: string },
  testInfo: TestInfo,
): Promise<void> {
  await testInfo.attach("picture", {
    body: Buffer.from(picture.split(",")[1] ?? "", "base64"),
    contentType: "image/png",
  });
  testInfo.annotations.push({
    type: "difference",
    description: JSON.stringify(difference),
  });
  expect(difference.share).toBeLessThan(tolerance.share);
  expect(difference.worstTileShare).toBeLessThan(tolerance.worstTileShare);
  expect(difference.average).toBeLessThan(tolerance.average);
}

for (const name of ["market", "overview"] satisfies LookName[]) {
  test(`the ${name} looks like the approved picture`, async ({
    page,
    address,
  }, testInfo) => {
    await page.goto(`${address}look.html`);
    await page.waitForFunction(() => "checkLook" in window);
    const result = await page.evaluate(
      ([look, image]) => window.checkLook(look, image),
      [name, await readReference(name)] as const,
    );
    await expectSameLook(result, testInfo);
  });
}

for (const [game, { referenceStep }] of Object.entries(examples)) {
  test(`${game} looks like the moment that was chosen for it`, async ({
    page,
    address,
  }, testInfo) => {
    await page.goto(`${address}moments.html?game=${game}`);
    await page.waitForFunction(() => "moments" in window);
    const result = await page.evaluate(
      ([step, image]) => window.moments.check(step, image),
      [referenceStep, await readReference(game)] as const,
    );
    await expectSameLook(result, testInfo);
  });
}

const countOpenContexts = (page: Page) =>
  page.evaluate(() => window.graphics.countOpenContexts());
const countDrawCalls = (page: Page, selector = "body") =>
  page.evaluate((within) => window.graphics.countDrawCalls(within), selector);

/** Lets the browser draw some frames, if it wants to. */
const waitForFrames = (page: Page) =>
  page.evaluate(async () => {
    for (let frame = 0; frame < 5; frame++) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
  });

test("the stage frees everything when it closes and can open again", async ({
  page,
  address,
}) => {
  await watchGraphics(page);
  await page.goto(`${address}stage.html`);
  for (let visit = 0; visit < 2; visit++) {
    await expect(page.locator(".stage.live canvas")).toHaveCount(1, slowScene);
    expect(await countOpenContexts(page)).toBe(1);
    await page.getByRole("button", { name: "Close" }).click();
    await expect(page.locator("canvas")).toHaveCount(0);
    await expect.poll(() => countOpenContexts(page)).toBe(0);
    await page.getByRole("button", { name: "Open" }).click();
  }
});

test("the stage only draws while somebody can see it", async ({
  page,
  address,
}) => {
  await page.setViewportSize({ width: 320, height: 180 });
  await watchGraphics(page);
  const setHidden = (isHidden: boolean) =>
    page.evaluate((hidden) => {
      Object.defineProperty(document, "hidden", {
        value: hidden,
        configurable: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }, isHidden);

  await page.goto(`${address}stage.html`);
  await expect(page.locator(".stage.live")).toBeAttached(slowScene);
  const before = await countDrawCalls(page);
  await expect.poll(() => countDrawCalls(page)).toBeGreaterThan(before);

  await setHidden(true);
  const whenHidden = await countDrawCalls(page);
  await waitForFrames(page);
  expect(await countDrawCalls(page)).toBe(whenHidden);

  await setHidden(false);
  await expect.poll(() => countDrawCalls(page)).toBeGreaterThan(whenHidden);
});

test("only the minigame draws until the board comes back, many times", async ({
  page,
  address,
}) => {
  await page.setViewportSize({ width: 320, height: 180 });
  await watchGraphics(page);
  const district = '.stage[data-layer="DISTRICT"]';
  const minigame = '.stage[data-layer="MINIGAME"]';
  const isLive = slowScene;

  // Whoever reloads the page in the middle of a game must not wait for the
  // district, which nobody sees yet.
  await page.goto(`${address}minigame.html?district`);
  await expect(page.locator(`${minigame}.live`)).toBeAttached(isLive);
  expect(await page.locator(`${district} canvas`).count()).toBe(0);
  await page.evaluate(() => window.minigame.close());
  await expect(page.locator(`${district}.live`)).toBeAttached(isLive);

  for (let visit = 0; visit < 8; visit++) {
    await page.evaluate(() => window.minigame.open());
    await expect(page.locator(`${minigame}.live`)).toBeAttached(isLive);
    expect(await countOpenContexts(page)).toBe(2);
    const paused = await countDrawCalls(page, district);
    const running = await countDrawCalls(page, minigame);
    await expect
      .poll(() => countDrawCalls(page, minigame))
      .toBeGreaterThan(running);
    expect(await countDrawCalls(page, district)).toBe(paused);

    await page.evaluate(() => window.minigame.close());
    await expect(page.locator(minigame)).toHaveCount(0);
    // Everything of the minigame is gone, and the district is still there: it
    // goes on without being built again.
    await expect(page.locator(`${district}.live canvas`)).toHaveCount(1);
    await expect.poll(() => countOpenContexts(page)).toBe(1);
    await expect
      .poll(() => countDrawCalls(page, district))
      .toBeGreaterThan(paused);
  }
});

test("coming back to the board never shows an empty page", async ({
  page,
  address,
}) => {
  await page.setViewportSize({ width: 320, height: 180 });
  await watchGraphics(page, { isVisible: true });
  await page.goto(`${address}minigame.html?district&manual`);
  const pass = (milliseconds: number) =>
    page.evaluate((time) => window.minigame.pass(time, time), milliseconds);
  // In the pipeline, a single frame may take longer than the usual five seconds.
  const slowFrame = { timeout: 30_000 };
  const passUntil = (selector: string) =>
    expect
      .poll(async () => {
        await pass(1);
        return page.locator(selector).count();
      }, slowFrame)
      .toBe(1);
  await page.evaluate(() => window.minigame.close());
  await passUntil('.stage.live[data-layer="DISTRICT"]');
  await page.evaluate(() => window.minigame.open());
  await passUntil('.stage.live[data-layer="MINIGAME"]');

  // Nothing is drawn from here on, so this is what the player sees before the
  // first new frame of the district.
  await page.evaluate(() => window.minigame.close());
  await expect(page.locator(".minigame")).toHaveCount(0);
  // Without a picture on the stage, the image of the page would be visible.
  await page.addStyleTag({ content: "body { background: white !important }" });
  const picture = await page.screenshot();
  const share = await page.evaluate(async (image) => {
    const bitmap = await createImageBitmap(
      await (await fetch(`data:image/png;base64,${image}`)).blob(),
    );
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const paper = canvas.getContext("2d");
    paper?.drawImage(bitmap, 0, 0);
    const { data = [] } =
      paper?.getImageData(0, 0, bitmap.width, bitmap.height) ?? {};
    let white = 0;
    for (let pixel = 0; pixel < data.length; pixel += 4) {
      const [red = 0, green = 0, blue = 0] = data.slice(pixel, pixel + 3);
      if (Math.min(red, green, blue) > 250) white++;
    }
    return white / (bitmap.width * bitmap.height);
  }, picture.toString("base64"));
  expect(share).toBeLessThan(0.01);
});

test("without a graphics card, a minigame shows its flat picture", async ({
  page,
  address,
}) => {
  // This browser says that it renders in software.
  await page.goto(`${address}minigame.html?skip=11&figures=6`);
  await expect(page.locator(".flat-view")).toBeVisible();
  await expect(page.locator(".minigame .stage")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Häcksler");
  // The game is the same as in the scene, with all six of them.
  await expect(page.locator(".player-cards li")).toHaveCount(6);
  await expect(page.getByRole("status").getByText("Los!")).toBeAttached(
    slowScene,
  );
});

test("a graphics card that is too slow for a game counts as none", async ({
  page,
  address,
}) => {
  await page.setViewportSize({ width: 320, height: 180 });
  await watchGraphics(page, { isVisible: true });
  await page.goto(`${address}minigame.html`);
  await expect(page.locator(".minigame .stage.live")).toBeAttached(slowScene);
  // Without a real one, a frame takes much longer than it may.
  await expect(page.locator(".flat-view")).toBeVisible({ timeout: 80_000 });
  await expect.poll(() => countOpenContexts(page)).toBe(0);
});

test("if the graphics card gives up, the game goes on in the flat picture", async ({
  page,
  address,
}) => {
  await page.setViewportSize({ width: 320, height: 180 });
  await watchGraphics(page);
  await page.goto(`${address}minigame.html`);
  await expect(page.locator(".minigame .stage.live")).toBeAttached(slowScene);
  await page.locator(".minigame .stage canvas").evaluate((canvas) => {
    const context = (canvas as HTMLCanvasElement).getContext("webgl2");
    context?.getExtension("WEBGL_lose_context")?.loseContext();
  });
  await expect(page.locator(".flat-view")).toBeVisible();
  await expect.poll(() => countOpenContexts(page)).toBe(0);
});

/** Neither a text that is cut off nor one that makes the page scroll. */
async function expectNothingOutside(page: Page, when: string): Promise<void> {
  const outside = await page.evaluate(() => {
    const texts = document.querySelectorAll<HTMLElement>(
      ".minigame h1, .minigame h2, .minigame dd, .minigame b, .minigame li",
    );
    return [...texts]
      .filter((text) => {
        const { left, top, right, bottom } = text.getBoundingClientRect();
        const isCut = text.scrollWidth > text.clientWidth + 1;
        return (
          left < 0 ||
          top < 0 ||
          right > innerWidth ||
          bottom > innerHeight ||
          (isCut && text.matches(".player-cards p, .placements b"))
        );
      })
      .map(({ innerText }) => innerText);
  });
  expect(outside, when).toEqual([]);
  const { scrollWidth, scrollHeight } = await page.evaluate(() => {
    const { scrollWidth, scrollHeight } = document.documentElement;
    return { scrollWidth, scrollHeight };
  });
  expect(scrollWidth).toBeLessThanOrEqual(1280);
  expect(scrollHeight).toBeLessThanOrEqual(720);
}

for (const { game, figureCount } of [
  { game: "shredder", figureCount: 2 },
  { game: "shredder", figureCount: 6 },
  { game: "pallet-sumo", figureCount: 2 },
  { game: "market-bell", figureCount: 2 },
]) {
  test(`everything fits on the screen in ${game} for ${figureCount}`, async ({
    page,
    address,
  }) => {
    test.setTimeout(300_000);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(
      `${address}minigame.html?game=${game}&figures=${figureCount}&manual`,
    );
    const pass = () => page.evaluate(() => window.minigame.pass(400));
    await expect
      .poll(async () => {
        await pass();
        return page.locator(".flat-view").isVisible();
      })
      .toBe(true);
    // From the explanation to the ranking, whoever that is by then.
    const phases = ["EXPLAINING", "COUNTDOWN", "PLAYING", "RANKING"];
    for (const phase of phases) {
      await expect
        .poll(
          async () => {
            await pass();
            return page.locator(`[data-phase="${phase}"]`).count();
          },
          { intervals: [0], timeout: 150_000 },
        )
        .toBe(1);
      await expectNothingOutside(page, phase);
    }
    // The ranking comes last, once everybody has seen who won.
    const ranking = page.locator(".placements .winner");
    await expect
      .poll(
        async () => {
          await pass();
          return ranking.count();
        },
        { intervals: [0], timeout: 60_000 },
      )
      .toBe(1);
    // It slides into the picture first.
    await page.evaluate(() =>
      Promise.all(
        document
          .getAnimations()
          .filter(({ effect }) => effect?.getTiming().iterations !== Infinity)
          .map(({ finished }) => finished.catch(() => undefined)),
      ),
    );
    await expectNothingOutside(page, "the stage of the winner");
  });
}

test.describe("on a phone", () => {
  test.use({
    viewport: { width: 780, height: 360 },
    hasTouch: true,
    isMobile: true,
  });

  for (const figureCount of [2, 4, 6]) {
    test(`nothing covers the dials, and no card cuts off a word (${figureCount})`, async ({
      page,
      address,
    }) => {
      await page.goto(
        `${address}minigame.html?game=rigged-scales&figures=${figureCount}&skip=12&manual`,
      );
      const slip = page.locator(".scales-slip");
      await expect
        .poll(
          async () => {
            await page.evaluate(() => window.minigame.pass(400));
            return slip.count();
          },
          { intervals: [100], timeout: 60_000 },
        )
        .toBe(1);
      const picture = await page.locator(".flat-view").boundingBox();
      const order = await slip.boundingBox();
      if (!picture || !order) throw new Error("Both have to be on the page");
      // The lower edge of the dials, see `createFlatScales`.
      const dialsEnd = picture.y + (picture.height * (170 + 74)) / 560;
      expect(order.y).toBeGreaterThan(dialsEnd);
      expect(order.y + order.height).toBeLessThanOrEqual(360);
      const cut = await page
        .locator(".player-cards :is(b, p), .scales-slip :is(b, span)")
        .evaluateAll((texts) =>
          texts
            .filter(({ scrollWidth, clientWidth }) => scrollWidth > clientWidth)
            .map(({ textContent }) => textContent),
        );
      expect(cut).toEqual([]);
    });
  }
});

test("both sides of a game with teams read what they have to do", async ({
  page,
  address,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  for (const { you, own } of [
    { you: 0, own: "Schichtleitung" },
    { you: 4, own: "Belegschaft" },
  ]) {
    // The second seed keeps both of them on these sides.
    const query = `game=foreman&figures=6&you=${you}&seed=2&manual`;
    await page.goto(`${address}minigame.html?${query}`);
    // With an example or without one.
    const panel = page.locator(".lesson-panel, .minigame-panel");
    await expect(panel.locator(".team-name").first()).toHaveText(`Du: ${own}`);
    // Only the own keys, or nobody would know which ones count.
    const keys = page.locator(".keyboard dt, .team-task.own dt");
    expect(await keys.count()).toBeGreaterThan(1);
    await expect(page.locator(".team-task:not(.own) dt")).toHaveCount(0);
    const box = await panel.boundingBox();
    expect((box?.y ?? 0) + (box?.height ?? 720)).toBeLessThan(720);
  }
});

test("an example explains the game until everybody is ready", async ({
  page,
  address,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  // Without a graphics card, so in the flat picture.
  await page.goto(`${address}minigame.html?figures=6&manual`);
  const pass = (milliseconds: number) =>
    page.evaluate((time) => window.minigame.pass(time), milliseconds);
  await expect
    .poll(async () => {
      await pass(30);
      return page.locator(".flat-view").isVisible();
    })
    .toBe(true);
  await pass(300);
  const keysDown = page.locator(".key.down");
  // Both the letter and the arrow, because both of them do the same.
  await expect(keysDown).toHaveText(["S", "↓"]);
  await pass(1200);
  await expect(keysDown).toContainText(["Leertaste"]);
  await expect(page.locator(".caption")).toContainText("Kiste");

  // Nothing of the explanation covers the picture.
  const boxOf = async (selector: string) => {
    const box = await page.locator(selector).boundingBox();
    if (!box) throw new Error(`There is no ${selector}`);
    return box;
  };
  const [picture, panel, keyboard] = await Promise.all(
    [".picture", ".lesson-panel", ".keyboard"].map(boxOf),
  );
  if (!picture || !panel || !keyboard) throw new Error("Something is missing");
  expect(panel.x + panel.width).toBeLessThan(picture.x);
  expect(keyboard.y).toBeGreaterThan(picture.y + picture.height);

  // Everybody else is a bot, and those are always ready.
  await expect(page.locator(".readers .ready")).toHaveCount(5);
  await page.keyboard.press("Enter");
  await pass(100);
  await expect(page.locator(".minigame")).toHaveAttribute(
    "data-phase",
    "COUNTDOWN",
  );
  await expect(page.locator(".shutter")).toHaveAttribute(
    "data-state",
    "CLOSING",
  );
  await pass(1000);
  await expect(page.locator(".shutter")).toHaveCount(0);
  await expect(page.locator(".television, .keyboard")).toHaveCount(0);
  await expect(page.locator(".player-cards li")).toHaveCount(6);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Häcksler");
});

test("the examples and the game share a single graphics context", async ({
  page,
  address,
}) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 320, height: 180 });
  await watchGraphics(page);
  await page.goto(`${address}minigame.html?manual`);
  const pass = (milliseconds: number) =>
    // With fewer than twelve frames per second, the stage would give up.
    page.evaluate((time) => window.minigame.pass(time, 50), milliseconds);
  await expect
    .poll(async () => {
      await pass(1);
      return page.locator(".minigame .stage.live").count();
    }, slowScene)
    .toBe(1);
  const canvas = await page.locator(".stage canvas").elementHandle();
  // One example, the break after it, and the beginning of the next one.
  await pass(11_100);
  await expect(page.locator(".test-card")).toBeVisible();
  await expect
    .poll(async () => {
      await pass(100);
      return page.locator(".test-card").count();
    }, slowScene)
    .toBe(0);
  expect(await countOpenContexts(page)).toBe(1);

  await page.keyboard.press("Enter");
  await expect
    .poll(async () => {
      await pass(100);
      return page.locator('[data-act="GAME"] .shutter').count();
    }, slowScene)
    .toBe(0);
  const before = await countDrawCalls(page);
  await pass(200);
  expect(await countDrawCalls(page)).toBeGreaterThan(before);
  expect(await countOpenContexts(page)).toBe(1);
  // It is still the same one, only larger.
  expect(await canvas?.evaluate((element) => element.isConnected)).toBe(true);
  await page.evaluate(() => window.minigame.close());
  await expect.poll(() => countOpenContexts(page)).toBe(0);
});

test("the frame rate only appears after pressing F2", async ({
  page,
  address,
}) => {
  await page.goto(`${address}stage.html`);
  await expect(page.locator(".stage.live")).toBeAttached(slowScene);
  await expect(page.locator(".frame-rate")).toHaveCount(0);
  await page.keyboard.press("F2");
  await expect(page.locator(".frame-rate")).toContainText(/ × \d+$/);
  await page.keyboard.press("F2");
  await expect(page.locator(".frame-rate")).toHaveCount(0);
});

test("a browser without WebGL 2 gets a clear message", async ({
  page,
  address,
}) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto(`${address}stage.html`);
  await expect(page.locator(".notice")).toContainText("WebGL 2");
  await expect(page.locator("canvas")).toHaveCount(0);
});

test("practicing leaves nothing behind, ten times over", async ({
  page,
  address,
}) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 320, height: 180 });
  await watchGraphics(page);
  await page.goto(`${address}practice.html`);
  const developer = await page.context().newCDPSession(page);
  const measure = async () => {
    await developer.send("HeapProfiler.collectGarbage");
    const { usedSize } = await developer.send("Runtime.getHeapUsage");
    const { nodes, jsEventListeners } = await developer.send(
      "Memory.getDOMCounters",
    );
    return { usedSize, nodes, jsEventListeners };
  };
  const explanation = page.locator('[data-act="LESSON"] .stage.live canvas');
  const practice = page.locator('[data-act="GAME"] .stage.live canvas');
  const expectOnly = async (stage: typeof practice) => {
    await expect(stage).toHaveCount(1, slowScene);
    await expect(page.locator("canvas:not(.portrait)")).toHaveCount(1);
    await expect.poll(() => countOpenContexts(page)).toBe(1);
  };

  await expectOnly(explanation);
  const measurements = [];
  for (let visit = 0; visit < 10; visit++) {
    await page
      .getByRole("button", { name: "Erst üben" })
      .dispatchEvent("click");
    await expect(page.locator(".practice-mark")).toBeAttached();
    await expect(page.locator(".television")).toHaveCount(0);
    await expectOnly(practice);
    await page.keyboard.press("Escape");
    await expectOnly(explanation);
    await expect(page.locator(".practice-mark")).toHaveCount(0);
    measurements.push(await measure());
  }
  // The first visits load what stays, such as the rules and the portraits.
  const early = measurements[2];
  const late = measurements[9];
  if (!early || !late) throw new Error("Nobody has practiced");
  test.info().annotations.push({
    type: "memory",
    description: JSON.stringify(measurements),
  });
  expect(late.usedSize - early.usedSize).toBeLessThan(8_000_000);
  expect(late.nodes).toBeLessThan(early.nodes * 1.5);
  expect(late.jsEventListeners).toBeLessThan(early.jsEventListeners * 1.5);
});

test("whoever practices keeps their place and is there when it starts", async ({
  page,
  address,
}) => {
  const loaded: string[] = [];
  page.on("request", (request) => loaded.push(request.url()));
  const hasKit = () => loaded.some((url) => /practice\/kit|-bot\.ts/.test(url));
  // Without a graphics card, so in the flat picture.
  await page.goto(`${address}practice.html?game=forklift`);
  const own = page.locator(".lesson-panel .team-name");
  const team = (await own.innerText()).replace("Du: ", "");
  const readers = page.locator(".readers li");
  await expect(readers.nth(1)).toBeVisible();

  await page.getByRole("button", { name: "Erst üben" }).click();
  await expect(page.locator(".practice-mark")).toBeVisible();
  expect(hasKit()).toBe(true);
  // The same team, and everybody sees who does what.
  const side = page.locator(".player-cards .team", { hasText: "Jonas" });
  await expect(side.locator(".team-name")).toHaveText(team);
  await page.evaluate(() => window.practice.send(0, { type: "READY" }));
  await expect(readers.filter({ hasText: "Mia" })).toHaveText(/ist bereit/);
  await expect(readers.filter({ hasText: "Jonas" })).toHaveText(/übt noch/);
  await expect(readers.filter({ hasText: "Lena" })).toHaveText(/liest noch/);

  // Whoever is ready goes on practicing until everybody else is.
  await page.keyboard.press("Enter");
  await expect(readers.filter({ hasText: "Jonas" })).toHaveText(/ist bereit/);
  await expect(page.locator(".practice-mark")).toBeVisible();
  await page.evaluate(() => window.practice.send(2, { type: "READY" }));
  await expect(page.getByText("Jetzt zählt’s!")).toBeVisible();
  await expect(page.locator(".practice-mark")).toHaveCount(0);
  await expect(page.locator(".minigame")).toHaveCount(1);
  expect(await page.evaluate(() => window.practice.sent)).toEqual([
    { type: "PRACTICE", isPracticing: true },
    { type: "READY" },
  ]);
});

test("the practice ends for whoever forgets the time", async ({
  page,
  address,
}) => {
  // As after a reload in the middle of it.
  await page.goto(`${address}practice.html?practicing`);
  await expect(page.locator(".practice-mark")).toBeVisible();
  await page.evaluate(() => window.practice.pass(84_000));
  await expect(page.locator(".calm-time")).toContainText("6 s");
  await expect(page.locator(".practice-mark")).toBeVisible();
  await page.evaluate(() => window.practice.pass(6000));
  await expect(page.locator(".practice-mark")).toHaveCount(0);
  await expect(page.locator(".minigame")).toHaveAttribute(
    "data-phase",
    "COUNTDOWN",
  );
});

test("a practice that cannot be loaded does not break anything", async ({
  page,
  address,
}) => {
  await page.route("**/practice/kit.tsx*", (route) => route.abort());
  await page.goto(`${address}practice.html`);
  await page.getByRole("button", { name: "Erst üben" }).click();
  await expect(page.getByText("Üben klappt gerade nicht.")).toBeVisible();
  const view = await page.evaluate(() => window.practice.view());
  expect(view.practicing).toBeUndefined();
  await page.keyboard.press("Enter");
  await expect(page.getByText(/^Mia und Lena lesen noch/)).toBeVisible();
});

test("the waiting room lets everybody practice until the game starts", async ({
  page,
  address,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(`${address}practice.html?waiting`);
  await page.getByRole("button", { name: "Minispiele üben" }).click();
  const kinds = page.locator(".practice-kind");
  await expect(kinds).toHaveCount(4);
  await expect(kinds.getByRole("button")).toHaveCount(minigames.length);
  await expect(page.getByText("Sobald Mia startet")).toBeVisible();
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(360);

  await page.getByRole("button", { name: /^Maulwurf/ }).click();
  await expect(page.locator(".lesson-panel")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.locator(".practice-mark")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(kinds).toHaveCount(4);
  await page.getByRole("button", { name: /^Häcksler/ }).click();
  await expect(page.locator(".practice-tape")).toBeVisible();

  // The host does not ask whether somebody is in the middle of something.
  await page.evaluate(() => window.practice.send(0, { type: "START" }));
  await expect(page.locator(".practice-tape")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Erst üben" })).toBeVisible();
});
