import { expect, test, vi } from "vitest";
import { crateChain } from "../src/server/minigames/crate-chain.ts";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import {
  type CrateChainDetails,
  Chains,
} from "../src/shared/minigames/crate-chain.ts";
import { stepsPerSecond, type Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

/** Whole games take a while on a busy computer. */
vi.setConfig({ testTimeout: 30_000 });

const range = (count: number) => Array.from({ length: count }, (_, i) => i);
const strengths: BotStrength[] = ["WEAK", "AVERAGE", "STRONG"];

function play(seed: number, line: readonly BotStrength[]) {
  const { rules, createBot } = crateChain.create({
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
  const chains = new Chains(rules.details as CrateChainDetails);
  const [first, second] = chains.stateAt(step);
  return {
    seconds: step / stepsPerSecond,
    ranking: rules.rank(),
    margin: Math.abs(first.loaded.length - second.loaded.length),
    lostShare: (first.lost + second.lost) / (first.sent + second.sent),
  };
}

test.each([4, 6])("both sides win about equally often (%i)", (figureCount) => {
  const count = 150;
  let firstWins = 0;
  const margins: number[] = [];
  for (const seed of range(count)) {
    const line = range(figureCount).map(
      (position) => strengths[(seed + position) % 3] as BotStrength,
    );
    const { ranking, seconds, margin } = play(seed, line);
    if (ranking[0]?.includes(0) && ranking.length > 1) firstWins++;
    expect(ranking.flat().toSorted()).toEqual(range(figureCount));
    expect(seconds).toBeGreaterThan(17);
    expect(seconds).toBeLessThan(40.1);
    margins.push(margin);
  }
  expect(firstWins / count).toBeGreaterThan(0.36);
  expect(firstWins / count).toBeLessThan(0.64);
  // Most of the time, it stays close until the end.
  // Something golden more or less is no large lead.
  const close = margins.filter((margin) => margin <= 5);
  expect(close.length / count).toBeGreaterThan(0.55);
});

test("stronger bots drop less and are faster", () => {
  const results = strengths.map((strength) => {
    const games = range(20).map((seed) => play(seed, Array(4).fill(strength)));
    const sum = (read: (game: (typeof games)[number]) => number) =>
      games.reduce((total, game) => total + read(game), 0) / games.length;
    return {
      lost: sum((game) => game.lostShare),
      time: sum((game) => game.seconds),
    };
  });
  const [weak, average, strong] = results;
  expect(weak?.lost).toBeGreaterThan(average?.lost ?? 1);
  expect(average?.lost).toBeGreaterThan(strong?.lost ?? 1);
  expect(weak?.time).toBeGreaterThan(strong?.time ?? 60);
});
