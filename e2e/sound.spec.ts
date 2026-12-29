import { fileURLToPath } from "node:url";
import { test as base, expect, type Page } from "@playwright/test";
import react from "@vitejs/plugin-react";
import { createServer } from "vite";
import { levels } from "../src/client/sound/design.ts";
import { highestPeak } from "../src/client/sound/recording.ts";
import type { Measurement } from "./sound/sounds.ts";

/** These tests need nothing but Vite and a browser, not even a sound card. */
const test = base.extend<object, { address: string }>({
  address: [
    // Playwright reads from this pattern which fixtures are needed: none.
    async ({}, use) => {
      const server = await createServer({
        configFile: false,
        root: fileURLToPath(new URL("sound/", import.meta.url)),
        plugins: [react()],
        // Whoever changes a file during the tests must not reload their pages.
        server: { port: 0, fs: { allow: ["../.."] }, watch: null },
        logLevel: "error",
      });
      await server.listen();
      await use(server.resolvedUrls?.local[0] ?? "");
      await server.close();
    },
    { scope: "worker" },
  ],
});

/** In LUFS, how far a sound may be away from its level. */
const tolerance = 3;
/** How much quieter it may get on the speakers of a laptop. */
const laptopLoss = 9;

/** Everything that would be wrong with a sound, in words. */
function findFaults(sound: Measurement): string[] {
  const { level, isLoop, loudness, laptopLoudness, peak, edges } = sound;
  const [first, last] = edges;
  const faults = {
    "is silent": peak === 0,
    clips: peak > highestPeak + 0.001,
    "is not as loud as its level":
      Math.abs(loudness - levels[level]) > tolerance,
    "is too deep for a laptop": laptopLoudness < loudness - laptopLoss,
    "comes late": !isLoop && sound.delayMs > 40,
    "is cut off": !isLoop && sound.rest > 0.05,
    clicks: !isLoop && Math.max(Math.abs(first), Math.abs(last)) > 0.001,
    "has a gap in its loop":
      isLoop && Math.abs(first - last) > sound.largestJump,
  };
  return Object.entries(faults)
    .filter(([, isFault]) => isFault)
    .map(([fault]) => `${sound.name} ${fault}`);
}

async function openSounds(page: Page, address: string): Promise<void> {
  await page.goto(`${address}sounds.html`);
  await page.waitForFunction(() => "sounds" in window);
}

test("every sound can be heard, and none of them clips or clicks", async ({
  page,
  address,
}) => {
  await openSounds(page, address);
  const names = await page.evaluate(() => window.sounds.names());
  expect(new Set(names).size).toBe(names.length);
  const faults: string[] = [];
  for (const name of names) {
    const sound = await page.evaluate(
      (wanted) => window.sounds.measure(wanted),
      name,
    );
    faults.push(...findFaults(sound));
  }
  expect(faults).toEqual([]);
});

test("a recording fits in the place of its design", async ({
  page,
  address,
}) => {
  await openSounds(page, address);
  const measure = (name: string, seconds: number, pitch: number) =>
    page.evaluate(([one, file]) => window.sounds.measureTake(one, file), [
      name,
      { seconds, silence: 0.3, pitch },
    ] as const);
  const long = await measure("crate lands", 3, 1.5);
  expect(long.versions).toBe(2);
  // Not longer than the scene has time for, and without the nothing before it.
  expect(long.seconds).toBeCloseTo(1.5 * 0.34, 2);
  expect(long.first).toBeGreaterThan(5 * long.last);
  expect(Math.abs(long.loudness - levels.ACTION)).toBeLessThan(tolerance);
  expect(long.pitch).toBeGreaterThan(640);
  expect(long.pitch).toBeLessThan(680);

  const short = await measure("splash", 0.4, 1);
  expect(short.seconds).toBeCloseTo(0.4, 1);
  const loop = await measure("Häcksler blades", 3, 1);
  // All of it, apart from the seam
  expect(loop.seconds).toBeCloseTo(2.75, 1);
  expect(loop.last).toBeGreaterThan(0.8 * loop.first);
});

test("steps are dull, because nothing is heard as often", async ({
  page,
  address,
}) => {
  await openSounds(page, address);
  const names = await page.evaluate(() => window.sounds.names());
  const steps = names.filter((name) => name.startsWith("step of "));
  expect(steps).toHaveLength(6);
  for (const name of steps) {
    const { highest } = await page.evaluate(
      (wanted) => window.sounds.measure(wanted),
      name,
    );
    expect(highest, name).toBeLessThan(1000);
  }
});

test("everything at once is loud, but does not clip", async ({
  page,
  address,
}) => {
  await openSounds(page, address);
  const { peak } = await page.evaluate(() => {
    // Louder than any slider allows
    const all = window.sounds.names().map((name) => ({ name, volume: 1.5 }));
    const cues = all.map((cue) => ({ ...cue, at: 0.1, seconds: 1 }));
    return window.sounds.mix(cues, 2);
  });
  expect(peak).toBeGreaterThan(0.5);
  expect(peak).toBeLessThan(1);
});

/** In LUFS on average. The effects have to stand out from it. */
/** In LUFS, how loud every piece is on average, and how far off it may be. */
const musicLevel = { usual: -19, tolerance: 1.5 };

for (const { piece, seconds, options = {}, level = musicLevel.usual } of [
  // Through quiet and loud sections, with all the seams in between.
  { piece: "market", seconds: 130 },
  // The last ten seconds belong to it, and so does what comes before the game.
  { piece: "chase", seconds: 40, options: { endsAfter: 40 } },
  { piece: "chase", seconds: 18, options: { isWaiting: true }, level: -22.5 },
  { piece: "sneak", seconds: 40, options: { endsAfter: 40 }, level: -21 },
  { piece: "brawl", seconds: 40, options: { endsAfter: 40 } },
  { piece: "work", seconds: 40, options: { endsAfter: 40 } },
  { piece: "kitchen", seconds: 40, options: { endsAfter: 40 } },
  { piece: "nerves", seconds: 40, level: -27 },
  // Whoever has won may be heard.
  { piece: "winning", seconds: 4.9, level: -17 },
  { piece: "losing", seconds: 4.9, level: -19 },
  { piece: "closing", seconds: 21 },
]) {
  const isWaiting = "isWaiting" in options;
  const title = isWaiting ? `${piece}, while it is explained,` : piece;
  test(`the music "${title}" neither clips nor stops`, async ({
    page,
    address,
  }) => {
    await openSounds(page, address);
    const played = await page.evaluate(
      ([name, length, others]) =>
        window.sounds.perform(name, 0, length, others),
      [piece, seconds, options] as const,
    );
    expect(played.peak).toBeLessThan(0.9);
    expect(Math.abs(played.average - level)).toBeLessThan(musicLevel.tolerance);
    expect(played.longestSilence).toBeLessThan(piece === "nerves" ? 2 : 0.7);
    expect(played.laptopAverage).toBeGreaterThan(played.average - 6);
  });
}

test("a file with music plays instead of the band, again and again", async ({
  page,
  address,
}) => {
  await openSounds(page, address);
  const tape = await page.evaluate(() => window.sounds.performTape("chase", 8));
  // It was recorded much too quietly, and that must not matter.
  expect(Math.abs(tape.average - musicLevel.usual)).toBeLessThan(1);
  expect(tape.peak).toBeLessThan(0.9);
  expect(tape.longestSilence).toBeLessThan(0.1);
  expect(tape.jumpAtSeam).toBeLessThanOrEqual(tape.largestJump);
});

test("every recording fits between the end and the beginning", async ({
  page,
  address,
}) => {
  await openSounds(page, address);
  const names = await page.evaluate(() => window.sounds.recordings());
  for (const name of names) {
    const tape = await page.evaluate(
      (piece) => window.sounds.performRecording(piece),
      name,
    );
    const quieter = { nerves: 3, sneak: 2, winning: -2 }[name] ?? 0;
    const expected = musicLevel.usual - quieter;
    expect(Math.abs(tape.average - expected), name).toBeLessThan(2.5);
    expect(tape.peak, name).toBeLessThan(0.9);
    // Somebody may hold their breath while sneaking.
    expect(tape.longestSilence, name).toBeLessThan(2);
    expect(tape.jumpAtSeam, name).toBeLessThanOrEqual(tape.largestJump);
  }
});

declare global {
  interface Window {
    /** Every one the page has asked for. */
    audioContexts: AudioContext[];
  }
}

/** Has to be called before the page is opened. */
async function watchAudio(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.audioContexts = [];
    const { AudioContext } = window;
    window.AudioContext = class extends AudioContext {
      constructor(options?: AudioContextOptions) {
        super(options);
        window.audioContexts.push(this);
      }
    };
  });
}

const readStates = (page: Page) =>
  page.evaluate(() => window.audioContexts.map(({ state }) => state));

test("the page is silent until somebody presses something, and when it is hidden", async ({
  page,
  address,
}) => {
  await watchAudio(page);
  await page.goto(`${address}control.html`);
  const button = page.getByRole("button", { name: "Pressed" });
  await expect(button).toBeVisible();
  // Moving the mouse is not enough.
  await button.hover();
  expect(await readStates(page)).toEqual([]);
  await button.click();
  await expect.poll(() => readStates(page)).toEqual(["running"]);

  const setHidden = (isHidden: boolean) =>
    page.evaluate((hidden) => {
      Object.defineProperty(document, "hidden", {
        value: hidden,
        configurable: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }, isHidden);
  await setHidden(true);
  await expect.poll(() => readStates(page)).toEqual(["suspended"]);
  await setHidden(false);
  await expect.poll(() => readStates(page)).toEqual(["running"]);
});

test("volume and mute work with keys and mouse, and are remembered", async ({
  page,
  address,
}) => {
  await watchAudio(page);
  await page.goto(`${address}control.html`);
  await page.getByRole("button", { name: "Pressed" }).click();
  await page.keyboard.press("m");
  await expect.poll(() => readStates(page)).toEqual(["suspended"]);
  await expect(page.getByRole("button", { name: "Ton ist aus" })).toBeVisible();
  await page.keyboard.press("m");
  await expect.poll(() => readStates(page)).toEqual(["running"]);

  const opener = page.getByRole("button", { name: "Ton", exact: true });
  await opener.focus();
  await page.keyboard.press("Enter");
  const music = page.getByRole("slider", { name: "Musik" });
  await music.focus();
  // Nothing else on the page may react to the arrow keys meanwhile.
  await page.evaluate(() => {
    addEventListener("keydown", ({ key }) => {
      if (key.startsWith("Arrow")) document.title = "The map has moved";
    });
  });
  await page.keyboard.press("ArrowLeft");
  await expect(music).toHaveValue("65");
  await expect(page).not.toHaveTitle("The map has moved");
  await page.keyboard.press("Escape");
  await expect(music).toBeHidden();
  await expect(opener).toBeFocused();

  // Whoever has heard enough of Kresse still wants to hear the rest.
  await opener.click();
  await page.getByRole("button", { name: "Kresse, Klappe!" }).click();
  await page.mouse.click(5, 5);

  // With the mouse, the focus stays where it was, so that keys still play.
  await opener.click();
  const effects = page.getByRole("slider", { name: "Effekte" });
  await effects.click({ position: { x: 4, y: 10 } });
  await expect(effects).toHaveValue("0");
  await expect(effects).not.toBeFocused();
  await page.mouse.click(5, 5);
  await expect(effects).toBeHidden();

  await page.reload();
  await opener.click();
  await expect(music).toHaveValue("65");
  await expect(effects).toHaveValue("0");
  const silenced = page.getByRole("button", { name: "Kresse darf wieder" });
  await expect(silenced).toHaveAttribute("aria-pressed", "true");
});

test("a browser without any audio misses nothing but the sound", async ({
  page,
  address,
}) => {
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => errors.push(message));
  await page.addInitScript(() => {
    for (const name of ["AudioContext", "OfflineAudioContext"]) {
      Reflect.deleteProperty(window, name);
    }
  });
  await page.goto(`${address}control.html`);
  await page.getByRole("button", { name: "Pressed 0" }).click();
  await page.keyboard.press("m");
  await expect(page.getByRole("button", { name: "Pressed 1" })).toBeVisible();
  expect(errors).toEqual([]);
});
