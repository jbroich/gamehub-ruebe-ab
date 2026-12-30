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
  await page.touchscreen.tap(400, 60);
  await expect.poll(isFull).toBe(true);
});
