/**
 * Renders the reference images for `scene.spec.ts` with the approved prototype:
 *
 *     node e2e/scene/render-references.ts
 *
 * Only needed if a view or the size of the images changes. PLAYWRIGHT_CHROMIUM
 * can name another browser than the one Playwright installs.
 */
import { readFile, writeFile } from "node:fs/promises";
import { extname } from "node:path";
import { chromium } from "@playwright/test";
import { softwareRendering } from "./browser.ts";

const height = 540;
/** The prototype takes 0 for the market and 1 for the whole map. */
const views = { market: 0, overview: 1 };

const origin = "http://prototype.test";
const threeAddress = "https://cdn.jsdelivr.net/npm/three@0.180.0/";
const contentTypes: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".png": "image/png",
};
const repository = new URL("../../", import.meta.url);

/** Finds the file for an address, without any network. */
function fileFor(address: string): URL | undefined {
  if (address.startsWith(threeAddress)) {
    const path = address.slice(threeAddress.length);
    return new URL(`node_modules/three/${path}`, repository);
  }
  if (!address.startsWith(origin)) return undefined;
  const { pathname } = new URL(address);
  const path = pathname === "/" ? "/index.html" : pathname;
  return new URL(`prototype${path}`, repository);
}

const browser = await chromium.launch({
  args: softwareRendering,
  executablePath: process.env["PLAYWRIGHT_CHROMIUM"],
});
for (const [name, distance] of Object.entries(views)) {
  const page = await browser.newPage();
  await page.route("**", async (route) => {
    const file = fileFor(route.request().url());
    if (!file) return route.abort();
    await route.fulfill({
      body: await readFile(file),
      contentType: contentTypes[extname(file.pathname)] ?? "text/plain",
      headers: { "Access-Control-Allow-Origin": "*" },
    });
  });
  // The prototype reads its settings for tests from these variables.
  await page.addInitScript(
    `window.testHeight = ${height}; window.testFar = ${distance}; window.testStep = 0;`,
  );
  await page.goto(origin);
  await page.waitForFunction("window.liveInfo");
  const image = await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>("#view");
    // At quality 1, this format is lossless and smaller than PNG.
    return canvas?.toDataURL("image/webp", 1) ?? "";
  });
  const content = Buffer.from(image.split(",")[1] ?? "", "base64");
  await writeFile(new URL(`${name}.webp`, import.meta.url), content);
  await page.close();
}
await browser.close();
