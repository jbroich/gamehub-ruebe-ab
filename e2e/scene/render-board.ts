/**
 * Renders the board together with the signs and panels of the page, the way
 * somebody sees it during a game:
 *
 *     node e2e/scene/render-board.ts <folder> [names] [clarity]
 *
 * `names` limits it to some of the moments below, `clarity` is one of `TODAY`,
 * `CLEAR` and `VERY_CLEAR`. PLAYWRIGHT_CHROMIUM can name another browser than
 * the one Playwright installs.
 */
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import react from "@vitejs/plugin-react";
import { createServer } from "vite";
import type { Clarity } from "../../src/client/scene/district/emphasis.ts";
import type { BoardRequest } from "./board.tsx";
import { softwareRendering } from "./browser.ts";

const [folder, only, clarity = "TODAY"] = process.argv.slice(2);
if (!folder) throw new Error("Say where the pictures belong");

const moments: Record<string, BoardRequest> = {
  // The own turn, with two dice to choose from
  market: { pads: [3, 7, 1, 35], turn: 0, dice: [2, 5] },
  // Somebody else has the turn, and the own figure is somewhere in the picture.
  scrapyard: { pads: [51, 49, 53, 47], turn: 1 },
  greenhouse: { pads: [70, 67, 74, 65], turn: 0, dice: [1, 4] },
  alley: { pads: [58, 60, 56, 102], turn: 2 },
  "cold-store": { pads: [85, 93, 88, 83], turn: 0, dice: [2, 6] },
  port: { pads: [15, 13, 42, 18], turn: 1 },
  map: { pads: [3, 41, 58, 94], turn: 0, dice: [2, 5], isMapOpen: true },
};

const server = await createServer({
  configFile: false,
  root: fileURLToPath(new URL(".", import.meta.url)),
  plugins: [react()],
  server: { port: 0, fs: { allow: ["../.."] }, watch: null },
  logLevel: "error",
});
await server.listen();
const browser = await chromium.launch({
  args: softwareRendering,
  executablePath: process.env["PLAYWRIGHT_CHROMIUM"],
});
await mkdir(folder, { recursive: true });
for (const [name, request] of Object.entries(moments)) {
  if (only && !only.split(",").includes(name)) continue;
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
  });
  page.on("pageerror", (error) => console.error(error));
  await page.goto(`${server.resolvedUrls?.local[0]}board.html`);
  await page.waitForFunction(() => "drawBoard" in window);
  await page.evaluate((picked) => window.drawBoard(picked), {
    ...request,
    clarity: clarity as Clarity,
  });
  await page.screenshot({ path: `${folder}/${name}.png` });
  await page.close();
  console.log(name);
}
await browser.close();
await server.close();
