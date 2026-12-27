/**
 * Renders pictures of the gang in motion into a folder, to look at them:
 *
 *     node e2e/scene/render-figures.ts <folder> [what] [who]
 *
 * `what` is the name of a figure in capital letters, `faces`, `lineup`, `run`,
 * `fight`, `hop` or `work`. Without it, everything is rendered, which takes three
 * minutes. `who` limits the faces to some figures, as in `LOCKE,KOLBEN`.
 * PLAYWRIGHT_CHROMIUM can name another browser than the one Playwright installs.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { figureNames } from "../../src/client/scene/figures/cast.ts";
import { softwareRendering } from "./browser.ts";

const [folder, only, who] = process.argv.slice(2);
if (!folder) throw new Error("Say where the pictures belong");
const names = figureNames.filter(
  (name) => !who || who.split(",").includes(name),
);

/** Frames per second of the sequences */
const pace = 20;
const sequences = {
  run: { method: "drawRun", seconds: 2.4 },
  fight: { method: "drawFight", seconds: 3.4 },
  hop: { method: "drawHop", seconds: 2 },
} as const;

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
await page.goto(`${server.resolvedUrls?.local[0]}figures.html`);
await page.waitForFunction(() => "gang" in window);

async function save(path: string, picture: string): Promise<void> {
  await writeFile(path, Buffer.from(picture.split(",")[1] ?? "", "base64"));
}

await mkdir(folder, { recursive: true });
for (const name of figureNames) {
  if (only && only !== name) continue;
  const picture = await page.evaluate(
    (figure) => window.gang.drawSheet(figure),
    name,
  );
  await save(`${folder}/${name.toLowerCase()}.png`, picture);
}
if (!only || only === "faces") {
  const picture = await page.evaluate(
    (figures) => window.gang.drawFaces(figures),
    names,
  );
  await save(`${folder}/faces.png`, picture);
}
if (!only || only === "lineup") {
  const picture = await page.evaluate(() => window.gang.drawLineup());
  await save(`${folder}/lineup.png`, picture);
}
for (const [name, { method, seconds }] of Object.entries(sequences)) {
  if (only && only !== name) continue;
  await mkdir(`${folder}/${name}`, { recursive: true });
  for (let frame = 0; frame < seconds * pace; frame++) {
    const picture = await page.evaluate(
      ([what, time]) => window.gang[what](time),
      [method, frame / pace] as const,
    );
    const number = String(frame).padStart(3, "0");
    await save(`${folder}/${name}/${number}.png`, picture);
  }
}
if (!only || only === "work") {
  console.log(await page.evaluate(() => window.gang.countWork()));
}
await browser.close();
await server.close();
