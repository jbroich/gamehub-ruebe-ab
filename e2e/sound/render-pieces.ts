/**
 * Writes pieces of music as WAV files, together with their numbers:
 *
 *     node e2e/sound/render-pieces.ts <folder> chase:0:42:42 chase:0:16:waiting
 *
 * After the name come the first bar, how many seconds to play, and either
 * `waiting`, or after how many seconds the game is over. `solo=horn` lets only one
 * of them play.
 *
 * PLAYWRIGHT_CHROMIUM can name another browser than the one Playwright installs.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import type { PerformanceOptions } from "./sounds.ts";

const [folder, ...wishes] = process.argv.slice(2);
if (!folder) throw new Error("Name a folder for the files");
await mkdir(folder, { recursive: true });

const server = await createServer({
  configFile: false,
  root: fileURLToPath(new URL(".", import.meta.url)),
  server: { port: 0, fs: { allow: ["../.."] } },
  logLevel: "error",
});
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env["PLAYWRIGHT_CHROMIUM"],
});
const page = await browser.newPage();
page.on("pageerror", (error) => console.error(error));
await page.goto(`${server.resolvedUrls?.local[0]}sounds.html`);
await page.waitForFunction(() => "sounds" in window);

const rows: object[] = [];
for (const wish of wishes) {
  const [name = "", fromBar = "0", seconds = "30", ...rest] = wish.split(":");
  const options: Record<string, unknown> = {};
  for (const one of rest) {
    if (one === "waiting") options["isWaiting"] = true;
    else if (one.startsWith("solo=")) options["soloist"] = one.slice(5);
    else options["endsAfter"] = Number(one);
  }
  const startedAt = performance.now();
  const played = await page.evaluate(
    ([piece, bar, length, others]) =>
      window.sounds.perform(piece, bar, length, others),
    [
      name,
      Number(fromBar),
      Number(seconds),
      options as PerformanceOptions,
    ] as const,
  );
  const file = `${folder}/${[name, ...rest].join("-").replaceAll(/[ =]/g, "-")}`;
  await writeFile(`${file}.wav`, Buffer.from(played.wave, "base64"));
  await writeFile(`${file}.png`, Buffer.from(played.picture, "base64"));
  rows.push({
    wish,
    average: Number(played.average.toFixed(1)),
    laptop: Number(played.laptopAverage.toFixed(1)),
    peak: Number(played.peak.toFixed(2)),
    silence: Number(played.longestSilence.toFixed(2)),
    seconds: Number(((performance.now() - startedAt) / 1000).toFixed(1)),
  });
}
console.table(rows);
await browser.close();
await server.close();
