/**
 * Lists all sounds of the game with their numbers:
 *
 *     node e2e/sound/render-sounds.ts
 *
 * With a folder, it also writes every sound as a WAV file and as a picture,
 * with the waveform above and the frequencies below. Names after that choose
 * some of them, `Knarz` for everything with that in its name:
 *
 *     node e2e/sound/render-sounds.ts <folder> Knarz bell
 *
 * PLAYWRIGHT_CHROMIUM can name another browser than the one Playwright installs.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const [folder, ...filters] = process.argv.slice(2);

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

const names = (await page.evaluate(() => window.sounds.names())).filter(
  (name) =>
    filters.length === 0 || filters.some((filter) => name.includes(filter)),
);
const rows: object[] = [];
for (const name of names) {
  const sound = await page.evaluate(
    (wanted) => window.sounds.measure(wanted),
    name,
  );
  rows.push({
    name,
    level: sound.level,
    seconds: Number(sound.seconds.toFixed(2)),
    LUFS: Number(sound.loudness.toFixed(1)),
    laptop: Number(sound.laptopLoudness.toFixed(1)),
    peak: Number(sound.peak.toFixed(2)),
    delayMs: sound.delayMs,
    rest: Number(sound.rest.toFixed(3)),
    from: sound.lowest,
    center: sound.center,
    to: sound.highest,
    ms: Math.round(sound.recordingMs),
  });
  if (!folder) continue;
  await mkdir(folder, { recursive: true });
  const file = `${folder}/${name.replaceAll(" ", "-")}`;
  const wave = await page.evaluate(
    (wanted) => window.sounds.encode(wanted),
    name,
  );
  const picture = await page.evaluate(
    (wanted) => window.sounds.draw(wanted, 700, 360),
    name,
  );
  await writeFile(`${file}.wav`, Buffer.from(wave, "base64"));
  await writeFile(`${file}.png`, Buffer.from(picture, "base64"));
}
console.table(rows);
await browser.close();
await server.close();
