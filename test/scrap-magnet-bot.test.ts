import { expect, test, vi } from "vitest";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import { createScrapMagnetBot } from "../src/server/minigames/scrap-magnet-bot.ts";
import { scrapMagnet } from "../src/server/minigames/scrap-magnet.ts";
import {
  createScrapMagnetRules,
  scrapMagnet as numbers,
  Scrapyard,
  type ScrapMagnetDetails,
} from "../src/shared/minigames/scrap-magnet.ts";
import {
  idle,
  stepsPerSecond,
  type Input,
  type Pawn,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

/** Whole games take a while on a busy computer. */
vi.setConfig({ testTimeout: 60_000 });

const range = (count: number) => Array.from({ length: count }, (_, i) => i);
const strengths: BotStrength[] = ["WEAK", "AVERAGE", "STRONG"];

function play(seed: number, line: readonly BotStrength[]) {
  const { rules, createBot } = scrapMagnet.create({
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
  const yard = new Scrapyard(rules.details as ScrapMagnetDetails);
  return {
    seconds: step / stepsPerSecond,
    ranking: rules.rank(),
    catches: yard.countCatches(step),
    /** As if everybody had needed the whole time. */
    pressed: (yard.stateAt(step).pressed * numbers.gameSteps) / step,
  };
}

test.each([4, 6])("both sides win about equally often (%i)", (figureCount) => {
  const count = 80;
  let craneWins = 0;
  for (const seed of range(count)) {
    const line = range(figureCount).map(
      (position) => strengths[(seed + position) % 3] as BotStrength,
    );
    const { ranking, seconds } = play(seed, line);
    if (ranking[0]?.includes(0)) craneWins++;
    expect(ranking.flat().toSorted()).toEqual(range(figureCount));
    expect(seconds).toBeGreaterThan(10);
    expect(seconds).toBeLessThan(38.1);
  }
  expect(craneWins / count).toBeGreaterThan(0.32);
  expect(craneWins / count).toBeLessThan(0.62);
});

test("stronger bots are better on both sides", () => {
  const average = (
    line: readonly BotStrength[],
    read: (game: ReturnType<typeof play>) => number,
  ) => range(24).reduce((sum, seed) => sum + read(play(seed, line)), 0) / 24;
  const [weakest, , strongest] = strengths.map((runner) =>
    average(["AVERAGE", runner, runner, runner], (game) => game.pressed),
  );
  expect(strongest).toBeGreaterThan(weakest ?? 100);
  const [clumsy, , skilled] = strengths.map((operator) =>
    average(
      [operator, "AVERAGE", "AVERAGE", "AVERAGE"],
      (game) => game.catches / game.seconds,
    ),
  );
  expect(skilled).toBeGreaterThan(clumsy ?? 100);
});

type Bot = (pawns: readonly Pawn[], step: number) => Input;

/** A crane that always does the same, against average runners. */
function countCraneWins(
  figureCount: number,
  count: number,
  createCrane: (yard: Scrapyard, position: number) => Bot,
): number {
  return range(count).filter((seed) => {
    const rules = createScrapMagnetRules({
      figureCount,
      random: createRandom(seed),
    });
    const { yard } = rules;
    const bots = range(figureCount).map((position): Bot => {
      if (yard.isOperator(position)) return createCrane(yard, position);
      const random = createRandom(1000 * seed + position);
      const strength = "AVERAGE";
      return createScrapMagnetBot(yard, { position, strength, random });
    });
    let pawns: readonly Pawn[] = rules.pawns;
    for (let step = 1; !rules.isOver; step++) {
      const seen = pawns;
      pawns = rules.step(
        seen,
        bots.map((steer) => steer(seen, step)),
        step,
      );
    }
    return rules.rank()[0]?.includes(0);
  }).length;
}

test("a crane that never lets go of the key does not get far", () => {
  const inTheMiddle = countCraneWins(4, 30, () => () => ({
    ...idle,
    jump: true,
  }));
  expect(inTheMiddle).toBeLessThan(3);
  const chasing = countCraneWins(4, 30, (yard) => (pawns) => {
    const { x, z } = yard.findMagnet(pawns);
    const [prey] = pawns
      .filter((pawn, position) => yard.isRunning(pawn, position))
      .toSorted(
        (one, other) =>
          Math.hypot(one.x - x, one.z - z) -
          Math.hypot(other.x - x, other.z - z),
      );
    return {
      ...idle,
      x: Math.sign((prey?.x ?? x) - x),
      z: Math.sign((prey?.z ?? z) - z),
      jump: true,
    };
  });
  expect(chasing).toBeLessThan(18);
});
