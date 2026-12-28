/**
 * Renders the picture for the catalog of the hub into a file:
 *
 *     node e2e/scene/render-cover.ts <file.png>
 *
 * PLAYWRIGHT_CHROMIUM can name another browser than the one Playwright installs.
 */
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { softwareRendering } from "./browser.ts";

const [file] = process.argv.slice(2);
if (!file) throw new Error("Say where the picture belongs");
const server = await createServer({
  configFile: false,
  root: fileURLToPath(new URL(".", import.meta.url)),
  server: { port: 0, fs: { strict: false } },
  logLevel: "error",
});
await server.listen();
const browser = await chromium.launch({
  args: softwareRendering,
  executablePath: process.env["PLAYWRIGHT_CHROMIUM"],
});
const page = await browser.newPage();
page.on("pageerror", (error) => console.error(error));
await page.goto(`${server.resolvedUrls?.local[0]}cover.html`);
await page.waitForFunction(() => "drawCover" in window);
const picture = await page.evaluate(() => window.drawCover());
await writeFile(file, Buffer.from(picture.split(",")[1] ?? "", "base64"));
await browser.close();
await server.close();
