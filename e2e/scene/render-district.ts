/**
 * Renders the board into a folder, to look at it, and says how much work every
 * picture is for the graphics card:
 *
 *     node e2e/scene/render-district.ts <folder> [names] [clarity]
 *
 * `names` limits it to some of the pictures below, as in `market,overview`. With
 * `references`, it renders `market.webp` and `overview.webp` as `scene.spec.ts`
 * needs them. They are the approved look: whoever puts new ones into this folder
 * needs the consent of the owner first. `clarity` is `CLEAR` or `VERY_CLEAR`.
 * PLAYWRIGHT_CHROMIUM can name another browser than the one Playwright installs.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { softwareRendering } from "./browser.ts";
import type { Clarity } from "../../src/client/scene/district/emphasis.ts";
import type { DistrictRequest } from "./district.ts";

const [folder, only, clarity] = process.argv.slice(2);
if (!folder) throw new Error("Say where the pictures belong");

const size = { width: 1280, height: 720 };
const large = { width: 2560, height: 1440 };
const reference = { width: 960, height: 540, format: "image/webp" } as const;
const references: Record<string, DistrictRequest> = {
  market: { ...reference, focus: 0 },
  overview: reference,
};
const views: Record<string, DistrictRequest> = {
  // The two views of the reference pictures, see `look.ts`.
  market: { ...size, focus: 0 },
  overview: size,
  "market-four": { ...size, pads: [2, 5, 8, 4], focus: 1, hasFlags: true },
  "map-four": { ...size, pads: [5, 41, 58, 94], hasFlags: true },
  // A watchtower on every other turf that has a flag
  "map-towers": {
    ...size,
    pads: [5, 41, 58, 94],
    hasFlags: true,
    hasTowers: true,
    seconds: 1,
  },
  "market-towers": {
    ...size,
    pads: [7, 5, 8, 4],
    focus: 0,
    hasFlags: true,
    hasTowers: true,
  },
  "port-four": { ...size, pads: [15, 17, 41, 13], focus: 1, hasFlags: true },
  "alley-four": { ...size, pads: [58, 60, 101, 56], focus: 0, hasFlags: true },
  "cold-four": { ...size, pads: [86, 84, 93, 88], focus: 0, hasFlags: true },
  "green-four": { ...size, pads: [68, 75, 70, 66], focus: 0, hasFlags: true },
  "scrap-four": { ...size, pads: [50, 48, 52, 24], focus: 0, hasFlags: true },
  "ramp-four": { ...size, pads: [28, 30, 33, 26], focus: 1, hasFlags: true },
  "bridge-four": { ...size, pads: [22, 20, 24, 45], focus: 0, hasFlags: true },
  // Behind the menus, see `src/client/images/district.jpg`
  background: { width: 1600, height: 900, pads: [5, 41, 58, 94] },
  // Large enough to see what the neighbors are up to
  "neighbors-alley": { ...large, pads: [58, 60, 101, 56], focus: 0 },
  "neighbors-market": { ...large, pads: [2, 5, 8, 4], focus: 1 },
  "crowd-six": {
    ...size,
    pads: [5, 5, 5, 5, 5, 5],
    focus: 0,
    turn: 0,
    seconds: 0.5,
  },
  // As far as a player can turn the camera, to see that the town never ends
  "map-left": { ...size, look: [-0.6, 0.24] },
  "map-right": { ...size, look: [0.6, 0.24] },
  "cold-left": { ...size, pads: [83, 84], focus: 0, look: [0.6, 0.24] },
  "port-right": { ...size, pads: [44, 19], focus: 0, look: [-0.6, 0.24] },
  "green-left": { ...size, pads: [78, 72], focus: 0, look: [0.6, 0.24] },
  "scrap-right": { ...size, pads: [24, 46], focus: 0, look: [-0.6, 0.24] },
  "green-right": { ...size, pads: [78, 72], focus: 0, look: [-0.6, 0.24] },
  "scrap-above": { ...size, pads: [24, 46], focus: 0, look: [0.6, -0.3] },
  "map-narrow": { ...size, width: 960, height: 720 },
  "scrap-narrow": { width: 540, height: 960, pads: [48, 46], focus: 0 },
  // The same views a while later, to see what moves
  "cold-later": { ...size, pads: [86, 84, 93, 88], focus: 0, seconds: 4 },
  "map-later": { ...size, pads: [5, 41, 58, 94], seconds: 9 },
  "pair-dice": {
    ...size,
    pads: [41, 41, 14, 42],
    focus: 0,
    turn: 0,
    seconds: 0.5,
  },
};

const server = await createServer({
  configFile: false,
  root: fileURLToPath(new URL(".", import.meta.url)),
  server: { port: 0, fs: { allow: ["../.."] }, watch: null },
  logLevel: "error",
});
await server.listen();
const browser = await chromium.launch({
  args: softwareRendering,
  executablePath: process.env["PLAYWRIGHT_CHROMIUM"],
});
await mkdir(folder, { recursive: true });
const page = await browser.newPage();
page.on("pageerror", (error) => console.error(error));
await page.goto(`${server.resolvedUrls?.local[0]}district.html`);
await page.waitForFunction(() => "drawDistrict" in window);
const isReference = only === "references";
const wanted = isReference ? references : views;
for (const [name, request] of Object.entries(wanted)) {
  if (only && !isReference && !only.split(",").includes(name)) continue;
  const { picture, statistics } = await page.evaluate(
    (picked) => window.drawDistrict(picked),
    { ...request, ...(clarity && { clarity: clarity as Clarity }) },
  );
  const image = Buffer.from(picture.split(",")[1] ?? "", "base64");
  await writeFile(`${folder}/${name}.${isReference ? "webp" : "png"}`, image);
  console.log(name, statistics.drawCalls, statistics.triangles);
}
await browser.close();
await server.close();
