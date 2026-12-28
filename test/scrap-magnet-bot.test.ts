import { expect, test, vi } from "vitest";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import { scrapMagnet } from "../src/server/minigames/scrap-magnet.ts";
import {
  scrapMagnet as numbers,
  Scrapyard,
  type ScrapMagnetDetails,
} from "../src/shared/minigames/scrap-magnet.ts";
import { stepsPerSecond, type Pawn } from "../src/shared/movement.ts";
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
