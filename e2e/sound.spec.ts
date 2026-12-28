import { fileURLToPath } from "node:url";
import { test as base, expect } from "@playwright/test";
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

test("every sound can be heard, and none of them clips or clicks", async ({
  page,
  address,
}) => {
  await page.goto(`${address}sounds.html`);
  await page.waitForFunction(() => "sounds" in window);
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
