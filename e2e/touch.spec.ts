import { fileURLToPath } from "node:url";
import {
  test as base,
  type CDPSession,
  devices,
  expect,
  type Page,
} from "@playwright/test";
import react from "@vitejs/plugin-react";
import { createServer } from "vite";
import type { Input } from "../src/shared/movement.ts";

/** These tests need nothing but Vite and a browser that acts like a phone. */
const test = base.extend<object, { address: string }>({
  address: [
    // Playwright reads from this pattern which fixtures are needed: none.
    async ({}, use) => {
      const server = await createServer({
        configFile: false,
        root: fileURLToPath(new URL("touch/", import.meta.url)),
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

const { defaultBrowserType, ...phone } = devices["Pixel 7 landscape"];
test.use(phone);

interface Finger {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

/** Real fingers, several at once. Playwright itself only knows a short tap. */
class Hand {
  readonly #session: CDPSession;
  #fingers: Finger[] = [];

  constructor(session: CDPSession) {
    this.#session = session;
  }

  async press(finger: Finger): Promise<void> {
    this.#fingers.push(finger);
    await this.#send("touchStart");
  }

  async move(finger: Finger): Promise<void> {
    this.#fingers = this.#fingers.map((other) =>
      other.id === finger.id ? finger : other,
    );
    await this.#send("touchMove");
  }

  async lift(id: number): Promise<void> {
    const isLifted = (finger: Finger) => finger.id === id;
    // Contrary to its description, Chromium wants to know who is lifted.
    await this.#send("touchEnd", this.#fingers.filter(isLifted));
    this.#fingers = this.#fingers.filter((finger) => !isLifted(finger));
  }

  async #send(
    type: "touchStart" | "touchMove" | "touchEnd",
    fingers = this.#fingers,
  ): Promise<void> {
    await this.#session.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: fingers.map(({ id, x, y }) => ({ id, x, y })),
    });
  }
}

async function open(page: Page, address: string, game: string) {
  await page.goto(`${address}touch.html?game=${game}`);
  await expect(page.locator(".touch-controls")).toBeVisible();
  const hand = new Hand(await page.context().newCDPSession(page));
  /** Twice, because a short press still counts for one step. */
  const read = (): Promise<Input> =>
    page.evaluate(() => {
      window.readInput();
      return window.readInput();
    });
  const findMiddle = async (selector: string) => {
    const box = await page.locator(selector).boundingBox();
    if (!box) throw new Error(`There is no ${selector}`);
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  /** Browsers pass on what fingers do with the next frame. */
  const expectInput = (input: Partial<Input>) =>
    expect.poll(read).toMatchObject(input);
  return { hand, expectInput, findMiddle };
}

test("one thumb walks while the other one jumps", async ({ page, address }) => {
  const { hand, expectInput, findMiddle } = await open(
    page,
    address,
    "pickle-jar",
  );
  // The stick begins wherever the thumb comes down.
  await hand.press({ id: 1, x: 150, y: 220 });
  await expectInput({ x: 0, z: 0 });
  await hand.move({ id: 1, x: 190, y: 220 });
  await expectInput({ x: 1, z: 0, jump: false });
  await hand.move({ id: 1, x: 180, y: 190 });
  await expectInput({ x: 1, z: -1 });

  const jump = await findMiddle('.touch-button[data-press="JUMP"]');
  await hand.press({ id: 2, ...jump });
  await expectInput({ x: 1, z: -1, jump: true });
  await hand.lift(1);
  await expectInput({ x: 0, z: 0, jump: true });
  await hand.lift(2);
  await expectInput({ x: 0, z: 0, jump: false });
});

test("a thumb slides from one arrow to the other", async ({
  page,
  address,
}) => {
  const { hand, expectInput, findMiddle } = await open(
    page,
    address,
    "tray-ride",
  );
  await hand.press({ id: 1, ...(await findMiddle('[data-press="LEFT"]')) });
  await expectInput({ x: -1 });
  await hand.move({ id: 1, ...(await findMiddle('[data-press="RIGHT"]')) });
  await expectInput({ x: 1 });
  // A thumb that slips off still holds on to it.
  await hand.move({ id: 1, x: 500, y: 60 });
  await expectInput({ x: 1 });
  await hand.lift(1);
  await expectInput({ x: 0 });
});

test("the first tap leads to full screen", async ({ page, address }) => {
  await open(page, address, "tray-ride");
  const isFull = () => page.evaluate(() => document.fullscreenElement !== null);
  expect(await isFull()).toBe(false);
  // An edge from before must not stay, whatever has reported it.
  const setEdge = () =>
    page.evaluate(() => {
      document.documentElement.style.setProperty("--cut-bottom", "80px");
    });
  await setEdge();
  await page.touchscreen.tap(400, 60);
  await expect.poll(isFull).toBe(true);
  const findRest = () =>
    page.evaluate(
      () => innerHeight - document.body.getBoundingClientRect().bottom,
    );
  await expect.poll(findRest).toBe(0);
});

/** What cameras, round corners and the line to swipe on take away. */
const bare = { top: 0, right: 0, bottom: 0, left: 0 };
const phones = [
  { name: "between the bars of the browser", size: [697, 274], edges: bare },
  { name: "flat, with the bar of the browser", size: [740, 300], edges: bare },
  { name: "small, on its side", size: [667, 331], edges: bare },
  {
    name: "with a camera, on its side",
    size: [844, 340],
    edges: { ...bare, right: 47, bottom: 21, left: 47 },
  },
  {
    name: "with a camera, upright",
    size: [390, 760],
    edges: { ...bare, top: 47, bottom: 34 },
  },
  { name: "small, upright", size: [360, 660], edges: bare },
] as const;

for (const { name, size, edges } of phones) {
  test.describe(name, () => {
    const [width, height] = size;
    test.use({ viewport: { width, height } });

    for (const screen of ["waiting", "intro"]) {
      test(`everything of "${screen}" can be seen at once`, async ({
        page,
        address,
      }) => {
        const session = await page.context().newCDPSession(page);
        await session.send("Emulation.setSafeAreaInsetsOverride", {
          insets: edges,
        });
        await page.goto(`${address}touch.html?screen=${screen}`);
        await page.evaluate(() => document.fonts.ready);
        const box = await page.locator("main").boundingBox();
        if (!box) throw new Error("There is no page");
        expect(box.y).toBeGreaterThanOrEqual(edges.top);
        expect(box.x).toBeGreaterThanOrEqual(edges.left);
        expect(box.x + box.width).toBeLessThanOrEqual(width - edges.right);
        expect(box.y + box.height).toBeLessThanOrEqual(height - edges.bottom);
        // Nothing sticks out of its own sheet either, not even a long name.
        const isCut = await page
          .locator("main")
          .evaluate(
            (main) =>
              main.scrollWidth > main.clientWidth ||
              main.scrollHeight > main.clientHeight,
          );
        expect(isCut).toBe(false);
      });
    }
  });
}

test("the frame grows with the page when it goes to full screen", async ({
  page,
  address,
}) => {
  // Everything that a phone has left between its bars, and then without them.
  await page.setViewportSize({ width: 697, height: 274 });
  await page.goto(`${address}touch.html?screen=intro`);
  const body = page.locator("body");
  await expect.poll(async () => (await body.boundingBox())?.height).toBe(274);
  // Only once the browser has said how much of the page can be seen.
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      }),
  );
  await page.setViewportSize({ width: 780, height: 360 });
  await expect
    .poll(() => body.boundingBox())
    .toEqual({ x: 0, y: 0, width: 780, height: 360 });
});

test("an app that cuts off the page does not cut off the game", async ({
  page,
  address,
}) => {
  const { height } = page.viewportSize() ?? { height: 0 };
  // Twenty pixels below a title, and further down than the glass goes.
  await page.goto(`${address}touch.html`);
  await page.evaluate((source) => {
    document.documentElement.innerHTML = `<body style="margin: 0; overflow: hidden">
      <iframe src="${source}" style="display: block; margin-top: 20px;
        border: 0; width: 100vw; height: 100vh"></iframe></body>`;
  }, `${address}touch.html?screen=intro`);
  const frame = page.frameLocator("iframe").locator("body");
  await expect
    .poll(async () => {
      const box = await frame.boundingBox();
      return box && Math.round(box.y + box.height);
    })
    .toBe(height);
});
