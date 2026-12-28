import { describe, expect, test } from "vitest";
import { juicePress } from "../src/server/minigames/juice-press.ts";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import { readPress } from "../src/shared/minigames/juice-press.ts";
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
    playWithBots(juicePress, seedOf(round), strengths, tricks),
  );
  const isWonByOperators = rounds.filter(({ rules }) =>
    rules.rank()[0]?.includes(0),
  );
  return {
    operators: isWonByOperators.length / count,
    averageSeconds:
      rounds.reduce((sum, { seconds }) => sum + seconds, 0) / count,
    longestSeconds: Math.max(...rounds.map(({ seconds }) => seconds)),
  };
}

test.each([4, 6])("%i average bots are fair and take long enough", (count) => {
  const result = compare(120, fill(count, "AVERAGE"));
  expect(result.operators).toBeGreaterThan(0.38);
  expect(result.operators).toBeLessThan(0.7);
  expect(result.averageSeconds).toBeGreaterThan(24);
  expect(result.longestSeconds).toBeLessThan(41);
});

test("better runners stay dry more often", () => {
  const weak = compare(60, ["AVERAGE", ...fill(3, "WEAK")]);
  const strong = compare(60, ["AVERAGE", ...fill(3, "STRONG")]);
  expect(strong.operators).toBeLessThan(weak.operators - 0.2);
});

describe("tricks that must not work", () => {
  const bots = fill(4, "AVERAGE");

  test("dropping every plate as soon as possible", () => {
    const hurry: Trick = () => (pawns) => {
      const [own] = pawns;
      const press = own && readPress(own);
      return { ...idle, jump: press?.phase === "UP" && !press.isKeyDown };
    };
    expect(compare(60, bots, { 0: hurry }).operators).toBeLessThan(0.45);
  });

  test("waiting until nobody expects it anymore", () => {
    const never: Trick = () => () => idle;
    expect(compare(10, bots, { 0: never }).operators).toBe(0);
  });

  test("standing still and hoping for the best", () => {
    const still: Trick = () => () => idle;
    const tricks = { 1: still, 2: still, 3: still };
    expect(compare(20, bots, tricks).operators).toBe(1);
  });
});
