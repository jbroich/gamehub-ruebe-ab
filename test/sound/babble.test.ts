import { expect, test } from "vitest";
import { lines } from "../../src/client/host/lines.ts";
import { planBabble, readingMs } from "../../src/client/sound/babble.ts";
import {
  megaphoneOff,
  megaphoneOn,
  syllables,
} from "../../src/client/sound/effects/host.ts";

test("has a click at both ends and a syllable for every vowel", () => {
  const { sounds } = planBabble("Na, du Rübe?");
  expect(sounds.map(({ design }) => design)).toEqual([
    megaphoneOn,
    syllables.a,
    syllables.u,
    syllables.i,
    syllables.e,
    megaphoneOff,
  ]);
  // A question goes up at its end.
  const pitches = sounds.slice(1, -1).map(({ pitch }) => pitch);
  expect(pitches[2]).toBeGreaterThan(pitches[1] ?? 0);
});

test("is over before anybody has to go on", () => {
  for (const line of [...lines.duel, ...lines.winner, ...lines.trap]) {
    const { sounds, talksUntil } = planBabble(line);
    const times = sounds.map(({ at }) => at);
    expect(times).toEqual(times.toSorted((one, other) => one - other));
    expect(talksUntil).toBeLessThan(3000);
    expect(readingMs(line)).toBeGreaterThan(talksUntil);
    expect(readingMs(line)).toBeLessThan(4500);
  }
});
