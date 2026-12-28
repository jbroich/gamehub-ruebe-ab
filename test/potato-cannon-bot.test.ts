import { expect, test, vi } from "vitest";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import { potatoCannon } from "../src/server/minigames/potato-cannon.ts";
import type { PotatoCannonDetails } from "../src/shared/minigames/potato-cannon.ts";
import { stepsPerSecond, type Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

/** Whole games take a while on a busy computer. */
vi.setConfig({ testTimeout: 30_000 });

const range = (count: number) => Array.from({ length: count }, (_, i) => i);
const strengths: BotStrength[] = ["WEAK", "AVERAGE", "STRONG"];

function play(seed: number, line: readonly BotStrength[]) {
  const { rules, createBot } = potatoCannon.create({
    figureCount: line.length,
    random: createRandom(seed),
  });
  const bots = line.map((strength, position) =>
    createBot({
      position,
      strength,
      random: createRandom(1000 * seed + position),
    }),
  );
  let pawns: readonly Pawn[] = rules.pawns;
  let step = 0;
  while (!rules.isOver) {
    step++;
    const seen = pawns;
    pawns = rules.step(
      seen,
      bots.map((steer) => steer(seen, step)),
      step,
    );
  }
  return {
    seconds: step / stepsPerSecond,
    ranking: rules.rank(),
    details: rules.details as PotatoCannonDetails,
  };
}

test.each([4, 6])("both sides win about equally often (%i)", (figureCount) => {
  const count = 160;
  let gunnerWins = 0;
  for (const seed of range(count)) {
    const line = range(figureCount).map(
      (position) => strengths[(seed + position) % 3] as BotStrength,
    );
    const { ranking, seconds, details } = play(seed, line);
    if (ranking[0]?.includes(0)) gunnerWins++;
    expect(ranking.flat().toSorted()).toEqual(range(figureCount));
    expect(seconds).toBeLessThan(35);
    expect(details.shots.length).toBeGreaterThan(8);
  }
  expect(gunnerWins / count).toBeGreaterThan(0.4);
  expect(gunnerWins / count).toBeLessThan(0.6);
});

test("games stay open for long", () => {
  const lengths = range(60).map(
    (seed) => play(seed, Array<BotStrength>(4).fill("AVERAGE")).seconds,
  );
  const early = lengths.filter((seconds) => seconds < 20);
  expect(early.length / lengths.length).toBeLessThan(0.05);
});

test("a strong gunner holds the wall more often than a weak one", () => {
  const winsOf = (strength: BotStrength) =>
    range(80).filter((seed) => {
      const line: BotStrength[] = [strength, "AVERAGE", "AVERAGE", "AVERAGE"];
      return play(seed, line).ranking[0]?.includes(0);
    }).length;
  expect(winsOf("STRONG")).toBeGreaterThan(winsOf("WEAK"));
});
