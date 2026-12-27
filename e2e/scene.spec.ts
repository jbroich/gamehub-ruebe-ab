import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { test as base, expect, type LaunchOptions } from "@playwright/test";
import react from "@vitejs/plugin-react";
import { createServer } from "vite";
import { softwareRendering } from "./scene/browser.ts";
import type { LookName } from "./scene/look.ts";

const folder = fileURLToPath(new URL("scene/", import.meta.url));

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
        server: { port: 0, fs: { allow: ["../.."] } },
        logLevel: "error",
      });
      await server.listen();
      await use(server.resolvedUrls?.local[0] ?? "");
      await server.close();
    },
    { scope: "worker" },
  ],
});

/**
 * The approved look as numbers. The differences left today are a few outlines
 * that the prototype forgot, see `Baker`. Whoever changes the look on purpose
 * needs the approval of the owner and a new reference image.
 */
const tolerance = { share: 0.001, worstTileShare: 0.2, average: 0.15 };

for (const name of ["market", "overview"] satisfies LookName[]) {
  test(`the ${name} looks like the approved prototype`, async ({
    page,
    address,
  }, testInfo) => {
    const file = await readFile(`${folder}${name}.webp`);
    const reference = `data:image/webp;base64,${file.toString("base64")}`;
    await page.goto(`${address}look.html`);
    await page.waitForFunction(() => "checkLook" in window);
    const { difference, picture } = await page.evaluate(
      ([look, image]) => window.checkLook(look, image),
      [name, reference] as const,
    );
    await testInfo.attach(name, {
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
  });
}

test("the stage frees everything when it closes and can open again", async ({
  page,
  address,
}) => {
  // Browsers only allow a few graphics contexts, so none may be left behind.
  await page.addInitScript(() => {
    const contexts = new Set<WebGL2RenderingContext>();
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      ...request: Parameters<typeof original>
    ) {
      const context = original.apply(this, request);
      if (context instanceof WebGL2RenderingContext) contexts.add(context);
      return context;
    } as typeof original;
    Object.assign(window, {
      countOpenContexts: () =>
        [...contexts].filter((context) => !context.isContextLost()).length,
    });
  });
  const countOpenContexts = () =>
    page.evaluate<number>("window.countOpenContexts()");

  await page.goto(`${address}stage.html`);
  for (let visit = 0; visit < 2; visit++) {
    await expect(page.locator(".stage.live canvas")).toHaveCount(1, {
      timeout: 20_000,
    });
    expect(await countOpenContexts()).toBe(1);
    await page.getByRole("button", { name: "Close" }).click();
    await expect(page.locator("canvas")).toHaveCount(0);
    await expect.poll(countOpenContexts).toBe(0);
    await page.getByRole("button", { name: "Open" }).click();
  }
});

test("the stage only draws while somebody can see it", async ({
  page,
  address,
}) => {
  await page.setViewportSize({ width: 320, height: 180 });
  await page.addInitScript(() => {
    const original = WebGL2RenderingContext.prototype;
    const { getParameter, drawElements } = original;
    // Without a graphics card, the stage would stand still anyway.
    const nameOfRenderer = 0x9246;
    original.getParameter = function (name: number): unknown {
      if (name === nameOfRenderer) return "Some graphics card";
      return getParameter.call(this, name);
    };
    let drawCalls = 0;
    original.drawElements = function (...parameters) {
      drawCalls++;
      drawElements.apply(this, parameters);
    };
    Object.assign(window, { countDrawCalls: () => drawCalls });
  });
  const countDrawCalls = () => page.evaluate<number>("window.countDrawCalls()");
  const setHidden = (isHidden: boolean) =>
    page.evaluate((hidden) => {
      Object.defineProperty(document, "hidden", {
        value: hidden,
        configurable: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }, isHidden);

  await page.goto(`${address}stage.html`);
  await expect(page.locator(".stage.live")).toBeAttached({ timeout: 20_000 });
  // The faked graphics card asks for a high resolution. In the pipeline, a single
  // frame can then take longer than the usual five seconds.
  const slowFrame = { timeout: 30_000 };
  const before = await countDrawCalls();
  await expect.poll(countDrawCalls, slowFrame).toBeGreaterThan(before);

  await setHidden(true);
  const whenHidden = await countDrawCalls();
  await page.evaluate(async () => {
    for (let frame = 0; frame < 5; frame++) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
  });
  expect(await countDrawCalls()).toBe(whenHidden);

  await setHidden(false);
  await expect.poll(countDrawCalls, slowFrame).toBeGreaterThan(whenHidden);
});

test("the frame rate only appears after pressing F2", async ({
  page,
  address,
}) => {
  await page.goto(`${address}stage.html`);
  await expect(page.locator(".stage.live")).toBeAttached({ timeout: 20_000 });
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
