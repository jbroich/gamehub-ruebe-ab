import { describe, expect, test, vi } from "vitest";
import {
  createBuilderBot,
  createCrateCrazeBot,
  type Builder,
} from "../src/server/minigames/crate-craze-bot.ts";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import type { Autopilot } from "../src/server/room.ts";
import {
  crateCraze,
  createCrateCrazeRules,
  measureTower,
  type Yard,
} from "../src/shared/minigames/crate-craze.ts";
import { idle } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

/** Whole games take a while on a busy computer. */
vi.setConfig({ testTimeout: 60_000 });

const range = (count: number) => Array.from({ length: count }, (_, i) => i);

/** A whole game without any player. */
function play(
  seed: number,
  figureCount: number,
  createBot: (yard: Yard, position: number) => Autopilot,
) {
  const random = createRandom(seed);
  const rules = createCrateCrazeRules({ figureCount, random });
  const { yard } = rules;
  const positions = range(figureCount);
  const bots = positions.map((position) => createBot(yard, position));
  let { pawns } = rules;
  let step = 0;
  let collapseCount = 0;
  let leader = -1;
  let leaderCount = 0;
  let leaderBeforeStorm = -1;
  while (!rules.isOver) {
    step++;
    const seen = pawns;
    const inputs = bots.map((steer) => steer(seen, step));
    pawns = rules.step(seen, inputs, step);
    const sites = positions.map((position) => yard.siteAt(position, step));
    const heights = sites.map(({ tower }) => measureTower(tower));
    const highest = Math.max(...heights);
    if ((heights[leader] ?? -1) < highest) {
      leader = heights.indexOf(highest);
      leaderCount++;
    }
    if (step === crateCraze.buildSteps + 15) leaderBeforeStorm = leader;
    collapseCount += sites.filter(
      ({ collapse }) => collapse?.step === step && collapse.pieces.length > 1,
    ).length;
  }
  const heights = positions.map((position) =>
    measureTower(yard.siteAt(position, step).tower),
  );
  const ranking = rules.rank();
  const isTurnedByStorm = !ranking[0]?.includes(leaderBeforeStorm);
  return { ranking, heights, collapseCount, leaderCount, isTurnedByStorm };
}

const strengths: readonly BotStrength[] = ["WEAK", "AVERAGE", "STRONG"];

function playWith(seed: number, line: readonly BotStrength[]) {
  return play(seed, line.length, (yard, position) =>
    createCrateCrazeBot(yard, {
      position,
      strength: line[position] ?? "AVERAGE",
      random: createRandom(1000 * seed + position),
    }),
  );
}

const averageOf = (values: readonly number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

test("games are exciting with all numbers of figures", () => {
  const games = range(60).map((seed) => {
    const figureCount = 2 + (seed % 5);
    const line = range(figureCount).map(
      (position) => strengths[(seed + position) % 3] ?? "AVERAGE",
    );
    const game = playWith(seed, line);
    expect(game.ranking.flat().toSorted()).toEqual(range(figureCount));
    return { ...game, figureCount };
  });
  // Towers of three meters and more, for figures of less than two.
  expect(averageOf(games.flatMap(({ heights }) => heights))).toBeGreaterThan(
    250,
  );
  // Everybody loses a tower now and then, but nobody all the time.
  const collapses = games.map(
    ({ collapseCount, figureCount }) => collapseCount / figureCount,
  );
  expect(averageOf(collapses)).toBeGreaterThan(0.5);
  expect(averageOf(collapses)).toBeLessThan(1.6);
  expect(
    averageOf(games.map(({ leaderCount }) => leaderCount)),
  ).toBeGreaterThan(4);
  // The storm decides some games, and others were decided before.
  const turned = games.filter(({ isTurnedByStorm }) => isTurnedByStorm);
  expect(turned.length / games.length).toBeGreaterThan(0.2);
  expect(turned.length / games.length).toBeLessThan(0.75);
  const ties = games.filter(({ ranking }) => (ranking[0]?.length ?? 0) > 1);
  expect(ties.length / games.length).toBeLessThan(0.15);
});

/** The share of victories. Whoever shares one only gets a part of it. */
function countWins(
  rankings: readonly (readonly (readonly number[])[])[],
  figureCount: number,
): number[] {
  return range(figureCount).map((position) => {
    const wins = rankings.map(([best = []]) =>
      best.includes(position) ? 1 / best.length : 0,
    );
    return averageOf(wins);
  });
}

test("no place decides who wins", () => {
  const rankings = range(110).map(
    (seed) => playWith(seed, Array<BotStrength>(4).fill("AVERAGE")).ranking,
  );
  for (const share of countWins(rankings, 4)) {
    expect(share).toBeGreaterThan(0.12);
    expect(share).toBeLessThan(0.39);
  }
});

test("a stronger bot wins more often", () => {
  const rankings = range(90).map((seed) => playWith(seed, strengths).ranking);
  const [weak = 0, average = 0, strong = 0] = countWins(rankings, 3);
  expect(weak).toBeGreaterThan(0);
  expect(average).toBeGreaterThan(weak);
  expect(strong).toBeGreaterThan(average);
});

describe("courage", () => {
  const skill = { timingError: 4, foresight: 0.4 };
  const characters: Record<string, Builder> = {
    reckless: { ...skill, patience: 0 },
    brave: { ...skill, patience: 0.5 },
    timid: { ...skill, patience: 1 },
  };

  test("pays off, but not without any patience", () => {
    const line = Object.values(characters);
    const games = range(60).map((seed) =>
      play(seed, line.length, (yard, position) =>
        createBuilderBot(
          yard,
          position,
          line[position] as Builder,
          createRandom(100 * seed + position),
        ),
      ),
    );
    const rankings = games.map(({ ranking }) => ranking);
    const [reckless = 0, brave = 0, timid = 0] = countWins(rankings, 3);
    expect(brave).toBeGreaterThan(reckless);
    expect(reckless).toBeGreaterThan(0.15);
    expect(timid).toBeLessThan(0.1);
  });

  test("is not the same as hammering on the key", () => {
    const { heights } = play(2, 2, (yard, position) => {
      if (position === 0) {
        return (_, step) => ({ ...idle, jump: step % 2 === 0 });
      }
      const random = createRandom(position);
      return createCrateCrazeBot(yard, { position, strength: "WEAK", random });
    });
    expect(heights[0]).toBeLessThan(100);
    expect(heights[1]).toBeGreaterThan(heights[0] ?? Infinity);
  });
});
