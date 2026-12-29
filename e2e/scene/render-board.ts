/**
 * Renders the board together with the signs and panels of the page, the way
 * somebody sees it during a game:
 *
 *     node e2e/scene/render-board.ts <folder> [names] [width]x[height]
 *
 * `names` limits it to some of the moments below. The size is the one of the window.
 * PLAYWRIGHT_CHROMIUM can name another browser than
 * the one Playwright installs.
 */
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import react from "@vitejs/plugin-react";
import { createServer } from "vite";
import type { BoardRequest } from "./board.tsx";
import { startPad } from "../../src/shared/map.ts";
import { softwareRendering } from "./browser.ts";

const [folder, only, size = "1280x720"] = process.argv.slice(2);
const [width = 1280, height = 720] = size.split("x").map(Number);
if (!folder) throw new Error("Say where the pictures belong");

const lock = { type: "TURF_LOCKED", figure: 2, pad: 16, until: 5 } as const;

const moments: Record<string, BoardRequest> = {
  // The own turn, with two dice to choose from
  market: { pads: [3, 7, 1, 35], turn: 0, dice: [2, 5] },
  // Somebody else has the turn, and the own figure is somewhere in the picture.
  scrapyard: { pads: [51, 49, 53, 47], turn: 1 },
  greenhouse: { pads: [70, 67, 74, 65], turn: 0, dice: [1, 4] },
  alley: { pads: [58, 60, 56, 102], turn: 2 },
  "cold-store": { pads: [85, 93, 88, 83], turn: 0, dice: [2, 6] },
  port: { pads: [15, 13, 42, 18], turn: 1 },
  // Everybody waits for the first turn.
  start: { pads: Array<number>(6).fill(startPad), turn: 0, dice: [2, 5] },
  // Somebody gets their first turf.
  "turf-dealt": {
    pads: Array<number>(6).fill(startPad),
    turn: 0,
    claimed: 0,
    event: { type: "TURF_DEALT", figure: 1, pad: 16 },
    ageMs: 2300,
  },
  // First everybody sees the item, then what comes of it.
  "padlock-shown": { pads: [58, 60, 5, 102], turn: 2, event: lock, ageMs: 600 },
  "padlock-works": {
    pads: [58, 60, 5, 102],
    turn: 2,
    event: lock,
    ageMs: 2800,
  },
  "glue-works": {
    pads: [58, 60, 5, 102],
    turn: 2,
    event: { type: "GLUE_SPILLED", figure: 2, other: 1 },
    ageMs: 1950,
  },
  ...Object.fromEntries(
    (
      [
        ["fingers", { type: "LONG_FINGERS_USED", figure: 2, other: 1 }, 600],
        ["soap-shown", { type: "SOAP_LAID", figure: 2, pad: 5 }, 600],
        ["soap-lies", { type: "SOAP_LAID", figure: 2, pad: 5 }, 1600],
        [
          "soap-slipped",
          { type: "SOAP_SLIPPED", figure: 2, owner: 1, pad: 5 },
          300,
        ],
        ["loaded-die", { type: "LOADED_DIE_USED", figure: 2 }, 600],
        ["bet-shown", { type: "BET_PLACED", figure: 2, other: 1 }, 600],
        ["bet-works", { type: "BET_PLACED", figure: 2, other: 1 }, 1900],
        ["bet-won", { type: "BET_WON", figure: 2, other: 1, amount: 6 }, 700],
        ...([600, 2500, 4600] as const).map(
          (ageMs) =>
            [
              `trade-${ageMs}`,
              {
                type: "TURFS_TRADED",
                figure: 2,
                other: 1,
                taken: 16,
                given: 9,
              },
              ageMs,
            ] as const,
        ),
      ] as const
    ).map(([name, event, ageMs]) => [
      name,
      { pads: [58, 60, 5, 102], turn: 2, event, ageMs },
    ]),
  ),
  "loaded-die-asked": {
    pads: [3, 7, 1, 35],
    turn: 0,
    soaps: [6],
    question: {
      kind: "LOADED_DIE",
      options: [1, 2, 3, 4, 5, 6, "PASS"],
      fallback: "PASS",
    },
  },
  "bet-asked": {
    pads: [3, 7, 1, 35, 40, 77],
    turn: 0,
    question: {
      kind: "BETTING_SLIP",
      options: [0, 1, 2, 3, 4, 5, "PASS"],
      fallback: "PASS",
    },
  },
  "van-asked": {
    pads: [3, 41, 58, 94],
    turn: 0,
    question: {
      kind: "MOVING_VAN",
      options: [9, 16, 57, 63, 82, "PASS"],
      fallback: "PASS",
    },
  },
  // One hands something over to the other, right in front of everybody.
  ...Object.fromEntries(
    [300, 1100, 1600, 2500, 3400].map((ageMs) => [
      `toll-${ageMs}`,
      {
        pads: [3, 16, 5, 102],
        turn: 1,
        event: { type: "TOLL_PAID", figure: 1, owner: 0, pad: 16, amount: 5 },
        ageMs,
      },
    ]),
  ),
  ...Object.fromEntries(
    [300, 800, 1700, 2700].map((ageMs) => [
      `takeover-${ageMs}`,
      {
        pads: [58, 60, 16, 16],
        turn: 2,
        event: {
          type: "TURF_TAKEN_OVER",
          figure: 2,
          previousOwner: 3,
          pad: 16,
          price: 12,
        },
        ageMs,
      },
    ]),
  ),
  "duel-won": {
    pads: [58, 60, 16, 40, 41, 77],
    turn: 4,
    event: { type: "DUEL_WON", winner: 5, loser: 4, amount: 6 },
    ageMs: 3300,
  },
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
    viewport: { width, height },
  });
  page.on("pageerror", (error) => console.error(error));
  await page.goto(`${server.resolvedUrls?.local[0]}board.html`);
  await page.waitForFunction(() => "drawBoard" in window);
  await page.evaluate((picked) => window.drawBoard(picked), request);
  await page.screenshot({ path: `${folder}/${name}.png` });
  await page.close();
  console.log(name);
}
await browser.close();
await server.close();
