/**
 * Renders moments of Häcksler. Without anything else, it renders the reference
 * image for `scene.spec.ts`, which is only right after the owner has agreed to a
 * new look:
 *
 *     node e2e/scene/render-shredder.ts
 *
 * With a folder, a size and some steps, it only shows how they look:
 *
 *     node e2e/scene/render-shredder.ts <folder> 960x540 0 122 160 470
 *
 * SHREDDER_QUERY adds something to the address, such as `figures=6&seed=3`.
 * PLAYWRIGHT_CHROMIUM can name another browser than the one Playwright installs.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { softwareRendering } from "./browser.ts";
import { referenceStep } from "./reference-moment.ts";

const [folder, size = "960x540", ...steps] = process.argv.slice(2);
const [width = 960, height = 540] = size.split("x").map(Number);

const server = await createServer({
  configFile: false,
  root: fileURLToPath(new URL(".", import.meta.url)),
  server: { port: 0, fs: { allow: ["../.."] } },
  logLevel: "error",
});
await server.listen();
const browser = await chromium.launch({
  args: softwareRendering,
  executablePath: process.env["PLAYWRIGHT_CHROMIUM"],
});
const page = await browser.newPage();
page.on("pageerror", (error) => console.error(error));
const query = process.env["SHREDDER_QUERY"] ?? "";
await page.goto(`${server.resolvedUrls?.local[0]}shredder.html?${query}`);
await page.waitForFunction(() => "shredder" in window);

async function render(step: number, type: string): Promise<Buffer> {
  const { picture, work } = await page.evaluate(
    ([request, format]) => window.shredder.draw(request, format),
    [{ step, width, height }, type] as const,
  );
  console.log(step, work);
  return Buffer.from(picture.split(",")[1] ?? "", "base64");
}

if (folder) {
  await mkdir(folder, { recursive: true });
  for (const step of steps.map(Number)) {
    await writeFile(`${folder}/${step}.png`, await render(step, "image/png"));
  }
} else {
  const picture = await render(referenceStep, "image/webp");
  await writeFile(new URL("shredder.webp", import.meta.url), picture);
}
await browser.close();
await server.close();
