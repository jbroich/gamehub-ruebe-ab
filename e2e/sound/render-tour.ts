/**
 * Writes files for whoever wants to listen to the game without playing it: every
 * piece of music, and a tour of all effects together with a list of them.
 *
 *     node e2e/sound/render-tour.ts <folder>
 *
 * In the tour, a tick comes before every sound, and two before every tenth one.
 * The second part plays whole events of the board, as they sound in the game.
 *
 * PLAYWRIGHT_CHROMIUM can name another browser than the one Playwright installs.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { planSounds } from "../../src/client/sound/board-sounds.ts";
import type { BoardEvent } from "../../src/shared/board.ts";
import { district } from "../../src/shared/map.ts";
import type { MixCue } from "./sounds.ts";

const [folder] = process.argv.slice(2);
if (!folder) throw new Error("Name a folder for the files");

/** From which bar on, and for how long. */
const music = [
  { piece: "market", fromBar: 8, seconds: 61.5 },
  { piece: "chase", fromBar: 0, seconds: 45 },
  { piece: "sneak", fromBar: 0, seconds: 45 },
  { piece: "brawl", fromBar: 0, seconds: 45 },
  { piece: "work", fromBar: 0, seconds: 45 },
  { piece: "kitchen", fromBar: 0, seconds: 45 },
  { piece: "nerves", fromBar: 0, seconds: 45 },
  { piece: "winning", fromBar: 0, seconds: 6 },
  { piece: "losing", fromBar: 0, seconds: 6 },
  { piece: "closing", fromBar: 0, seconds: 24 },
] as const;

const padIn = (area: string) => district.findIndex((pad) => pad.area === area);
/** Figure 0 belongs to whoever listens. */
const scenes: readonly { title: string; events: readonly BoardEvent[] }[] = [
  {
    title: "Your turn, dice, three steps of Knarz, cash",
    events: [
      { type: "TURN_STARTED", figure: 0 },
      { type: "ROLLED", figure: 0, dice: [3, 5] },
      { type: "PICKED", figure: 0, die: 3 },
      ...[0, 1, 2].map(
        (from) => ({ type: "STEPPED", figure: 0, from, to: from + 1 }) as const,
      ),
      { type: "CASH_FOUND", figure: 0, pad: 3, amount: 3 },
    ],
  },
  {
    title: "Somebody claims a turf",
    events: [{ type: "TURF_CLAIMED", figure: 1, pad: 3, price: 8 }],
  },
  {
    title: "Somebody builds a watchtower",
    events: [{ type: "TURF_EXTENDED", figure: 1, pad: 3, price: 10 }],
  },
  {
    title: "Somebody takes over a turf",
    events: [
      {
        type: "TURF_TAKEN_OVER",
        figure: 1,
        previousOwner: 0,
        pad: 3,
        price: 12,
      },
    ],
  },
  {
    title: "Two swap their places",
    events: [{ type: "SWAPPED", figure: 1, other: 2, from: 3, to: 30 }],
  },
  {
    title: "The trap of the market: the forklift",
    events: [
      {
        type: "TRAPPED",
        figure: 1,
        from: padIn("MARKET"),
        to: padIn("PORT"),
      },
    ],
  },
  {
    title: "The trap everywhere else: the trapdoor",
    events: [
      {
        type: "TRAPPED",
        figure: 1,
        from: padIn("PORT"),
        to: padIn("MARKET"),
      },
    ],
  },
  {
    title: "Payday for four",
    events: [
      { type: "PAID_OUT", figure: 0, placement: 1, amount: 10 },
      { type: "PAID_OUT", figure: 1, placement: 2, amount: 6 },
      { type: "PAID_OUT", figure: 2, placement: 3, amount: 3 },
      { type: "PAID_OUT", figure: 3, placement: 4, amount: 1 },
    ],
  },
];
/** Until the next event may begin, for those that follow each other. */
const holdMs: Partial<Record<BoardEvent["type"], number>> = {
  TURN_STARTED: 700,
  ROLLED: 1350,
  PICKED: 400,
  STEPPED: 380,
};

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
await mkdir(folder, { recursive: true });
const write = (name: string, content: string) =>
  writeFile(`${folder}/${name}`, Buffer.from(content, "base64"));

for (const { piece, fromBar, seconds } of music) {
  const played = await page.evaluate(
    ([name, bar, length]) => window.sounds.perform(name, bar, length),
    [piece, fromBar, seconds] as const,
  );
  const { average, peak, longestSilence } = played;
  const file = `music-${piece.replaceAll(/\W+/g, "-")}`;
  await write(`${file}.wav`, played.wave);
  await write(`${file}.png`, played.picture);
  console.log(file, { average, peak, longestSilence });
}

const cues: MixCue[] = [];
const list: string[] = [];
let time = 0.5;
/** Says that something comes, and writes down what it is. */
function announce(title: string): void {
  const number = list.length + 1;
  const tickCount = number % 10 === 0 ? 2 : 1;
  for (let index = 0; index < tickCount; index++) {
    cues.push({ name: "clock", at: time + index * 0.16, volume: 0.4 });
  }
  time += 0.75;
  const minutes = Math.floor(time / 60);
  const seconds = String(Math.floor(time % 60)).padStart(2, "0");
  const position = String(number).padStart(3);
  list.push(`${position}  ${minutes}:${seconds}  ${title}`);
}

for (const name of await page.evaluate(() => window.sounds.names())) {
  const { seconds, isLoop, group } = await page.evaluate(
    (wanted) => window.sounds.measure(wanted),
    name,
  );
  announce(name);
  if (isLoop) {
    cues.push({ name, at: time, volume: 1.6, seconds: 4 });
    time += 4.6;
  } else if (group === "steps") {
    // Nobody can tell a gait from a single step.
    for (let step = 0; step < 4; step++) {
      cues.push({ name, at: time + step * 0.38, volume: 1.7 });
    }
    time += 2;
  } else {
    cues.push({ name, at: time });
    time += seconds + 0.5;
  }
}
for (const { title, events } of scenes) {
  announce(title);
  let last = time;
  for (const event of events) {
    const seats = { you: 0, characters: [0, 1, 2, 3] };
    for (const { at, design, volume, pan, pitch } of planSounds(event, seats)) {
      const start = time + at / 1000;
      cues.push({ name: design.name, at: start, volume, pan, pitch });
      last = Math.max(last, start);
    }
    time += (holdMs[event.type] ?? 0) / 1000;
  }
  time = last + 1.4;
}
const tour = await page.evaluate(
  ([all, seconds]) => window.sounds.mix(all, seconds),
  [cues, time] as const,
);
await write("effects.wav", tour.wave);
await writeFile(`${folder}/effects.txt`, `${list.join("\n")}\n`);
console.log("effects", { seconds: Math.round(time), peak: tour.peak });
await browser.close();
await server.close();
