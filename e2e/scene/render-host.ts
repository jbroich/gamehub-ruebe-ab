/**
 * Renders Kresse into a folder: three views, a close-up and all of her poses.
 *
 *     node e2e/scene/render-host.ts <folder>
 */
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { softwareRendering } from "./browser.ts";

const [folder] = process.argv.slice(2);
if (!folder) throw new Error("Say where the pictures belong");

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
await page.goto(`${server.resolvedUrls?.local[0]}host.html`);
await page.waitForFunction(() => "host" in window);
await mkdir(folder, { recursive: true });
for (const [name, method] of [
  ["views", "drawViews"],
  ["close-up", "drawCloseUp"],
  ["poses", "drawPoses"],
] as const) {
  const picture = await page.evaluate((what) => window.host[what](), method);
  await writeFile(
    `${folder}/${name}.png`,
    Buffer.from(picture.split(",")[1] ?? "", "base64"),
  );
}
await browser.close();
await server.close();
