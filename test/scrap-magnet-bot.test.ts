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
  const count = 100;
  let craneWins = 0;
  for (const seed of range(count)) {
    const line = range(figureCount).map(
      (position) => strengths[(seed + position) % 3] as BotStrength,
    );
    const { ranking, seconds } = play(seed, line);
    if (ranking[0]?.includes(0)) craneWins++;
    expect(ranking.flat().toSorted()).toEqual(range(figureCount));
    expect(seconds).toBeGreaterThan(10);
    expect(seconds).toBeLessThan(35.1);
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

/** Straight to a place, with the eight directions of the keys. */
function runTo(me: Pawn, x: number, z: number): Input {
  const steer = (missing: number) =>
    Math.abs(missing) < 0.15 ? 0 : Math.sign(missing);
  return { ...idle, x: steer(x - me.x), z: steer(z - me.z) };
}

/**
 * Four runners who never carry more than one piece, bring it to the press along
 * the closer edge, and never look up.
 */
function playItSafe(seed: number): boolean {
  const rules = createScrapMagnetRules({
    figureCount: 6,
    random: createRandom(seed),
  });
  const { yard } = rules;
  const operators = range(yard.operatorCount).map((position) =>
    createScrapMagnetBot(yard, {
      position,
      strength: "AVERAGE",
      random: createRandom(1000 * seed + position),
    }),
  );
  let pawns: readonly Pawn[] = rules.pawns;
  for (let step = 1; !rules.isOver; step++) {
    const seen = pawns;
    const { scraps, loads } = yard.stateAt(step - 1);
    const inputs = seen.map((me, position) => {
      const operator = operators[position];
      if (operator) return operator(seen, step);
      if (loads[position]?.length) {
        const isOutside = Math.abs(me.x) > numbers.startX - 0.2;
        const edge = me.z < 0 ? -2.7 : 2.7;
        const end = me.x < 0 ? -numbers.pressX - 1 : numbers.pressX + 1;
        return runTo(me, end, isOutside ? 0 : edge);
      }
      const [closest] = scraps.toSorted(
        (one, other) =>
          Math.hypot(one.x - me.x, one.z - me.z) -
          Math.hypot(other.x - me.x, other.z - me.z),
      );
      return closest ? runTo(me, closest.x, closest.z) : idle;
    });
    pawns = rules.step(seen, inputs, step);
  }
  return yard.stateAt(numbers.gameSteps).pressed >= numbers.target;
}

test("carrying single pieces along the edge is no way to win", () => {
  const count = 200;
  const wins = range(count).filter(playItSafe).length;
  expect(wins / count).toBeLessThan(0.55);
});
