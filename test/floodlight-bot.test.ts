import { describe, expect, test } from "vitest";
import { floodlight } from "../src/server/minigames/floodlight.ts";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import {
  findGaps,
  floodlight as rules,
  type FloodlightDetails,
} from "../src/shared/minigames/floodlight.ts";
import { idle } from "../src/shared/movement.ts";
import { playWithBots, type Trick } from "./play-with-bots.ts";

/** Far apart, because neighboring seeds begin alike. */
const seedOf = (round: number) => (round + 1) * 104_729;

const fill = (count: number, strength: BotStrength) =>
  Array<BotStrength>(count).fill(strength);

function compare(
  count: number,
  strengths: readonly BotStrength[],
  tricks: Readonly<Record<number, Trick>> = {},
) {
  const rounds = Array.from({ length: count }, (_, round) =>
    playWithBots(floodlight, seedOf(round), strengths, tricks),
  );
  const isWonByThieves = rounds.filter(
    (round) => !round.rules.rank()[0]?.includes(0),
  );
  return {
    thieves: isWonByThieves.length / count,
    averageSeconds:
      rounds.reduce((sum, { seconds }) => sum + seconds, 0) / count,
    /** Whether anything can still happen at that time. */
    openAfter: (seconds: number) =>
      rounds.filter((round) => round.seconds > seconds).length / count,
  };
}

test.each([4, 6])("%i average bots are fair and open to the end", (count) => {
  const result = compare(100, fill(count, "AVERAGE"));
  expect(result.thieves).toBeGreaterThan(0.33);
  expect(result.thieves).toBeLessThan(0.67);
  expect(result.averageSeconds).toBeGreaterThan(28);
  expect(result.openAfter(26)).toBeGreaterThan(0.75);
});

test("both sides win more often if they are better", () => {
  const guards = compare(60, ["STRONG", "WEAK", "WEAK", "WEAK"]);
  const thieves = compare(60, ["WEAK", "STRONG", "STRONG", "STRONG"]);
  expect(thieves.thieves).toBeGreaterThan(guards.thieves + 0.3);
});

describe("tricks that must not work", () => {
  const readThief = (details: unknown, position: number) =>
    (details as FloodlightDetails).thieves[position];

  /** Straight through always the same gap, without looking at any light. */
  const runBlindly =
    (position: number, gapNumber: number): Trick =>
    ({ details }) =>
    (pawns) => {
      const { containers, loot } = rules;
      const own = pawns[position];
      const gap = findGaps(pawns.length)[gapNumber] ?? 0;
      if (!own) return idle;
      const hasLoot = readThief(details, position)?.hasLoot ?? false;
      const isInside = own.z < containers.z;
      const isAligned = Math.abs(own.x - gap) < 0.3;
      const stock = loot.places.toSorted(
        (one, other) => Math.abs(one - own.x) - Math.abs(other - own.x),
      )[0];
      const side = hasLoot ? 1 : -1;
      const front = isInside ? containers.z - 1.4 : containers.z + 1.5;
      const [x, z] =
        hasLoot === isInside
          ? [gap, isAligned ? containers.z + side * 1.7 : front]
          : hasLoot
            ? [own.x, rules.safeZ + 0.5]
            : [stock ?? 0, loot.z + 0.4];
      const press = (way: number) =>
        Math.abs(way) > 0.15 ? Math.sign(way) : 0;
      return { ...idle, x: press(x - own.x), z: press(z - own.z) };
    };

  test("a guard who does nothing, or never changes the light", () => {
    const bots = fill(4, "AVERAGE");
    const sleep: Trick = () => () => idle;
    expect(compare(30, bots, { 0: sleep }).thieves).toBeGreaterThan(0.9);
    const sweep: Trick = () => (_, step) => ({
      ...idle,
      x: Math.floor(step / 50) % 2 === 0 ? 1 : -1,
    });
    expect(compare(30, bots, { 0: sweep }).thieves).toBeGreaterThan(0.9);
  });

  test("running blindly is no better than anything else", () => {
    const tricks = Object.fromEntries(
      [1, 2, 3].map((thief) => [thief, runBlindly(thief, thief)]),
    );
    const { thieves } = compare(80, fill(4, "AVERAGE"), tricks);
    expect(thieves).toBeLessThan(0.65);
  });

  test("everybody through the same gap", () => {
    const tricks = Object.fromEntries(
      [1, 2, 3].map((thief) => [thief, runBlindly(thief, 3)]),
    );
    const { thieves } = compare(30, fill(4, "AVERAGE"), tricks);
    expect(thieves).toBeLessThan(0.1);
  });
});
