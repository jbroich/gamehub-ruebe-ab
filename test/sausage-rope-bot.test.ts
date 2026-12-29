import { expect, test } from "vitest";
import { sausageRope } from "../src/server/minigames/sausage-rope.ts";
import { readSkipping } from "../src/shared/minigames/sausage-rope.ts";
import { type Pawn, stepsPerSecond } from "../src/shared/movement.ts";
import {
  expectFairPlaces,
  expectStrengthToCount,
  findAverage,
  playCrowds,
} from "./crowd.ts";
import { playWithBots, type Trick } from "./play-with-bots.ts";
import { createRopePerson } from "./sausage-rope-person.ts";

const countBumps = (pawns: readonly Pawn[]) =>
  pawns.map((pawn) => readSkipping(pawn).bumps);

test("somebody flies all the time, and it is over after 25 to 42 seconds", () => {
  const games = playCrowds(sausageRope, 40);
  const bumps = games.map(({ states }) =>
    findAverage(countBumps(states.at(-1) ?? [])),
  );
  expect(findAverage(bumps)).toBeGreaterThan(1.2);
  expect(findAverage(bumps)).toBeLessThan(4);
  const seconds = games.map(({ states }) => states.length / stepsPerSecond);
  expect(Math.min(...seconds)).toBeGreaterThan(25);
  expect(Math.max(...seconds)).toBeLessThan(43);
});

test.each([2, 6])("no place in the row decides who wins (%i)", (count) => {
  expectFairPlaces(sausageRope, count);
});

test("a stronger bot wins more often", () => {
  expectStrengthToCount(sausageRope);
});

/** In how many of these games somebody wins who plays differently than bots. */
function countWins(figureCount: number, findTrick: (seed: number) => Trick) {
  const rounds = 200;
  const bots = Array.from({ length: figureCount }, () => "AVERAGE" as const);
  let wins = 0;
  for (let seed = 1; seed <= rounds; seed++) {
    const position = seed % figureCount;
    const { rules } = playWithBots(sausageRope, seed, bots, {
      [position]: findTrick(seed),
    });
    const [best = []] = rules.rank();
    if (best.includes(position)) wins += 1 / best.length;
  }
  return wins / rounds;
}

test("a person wins about as often as a bot", () => {
  const share = countWins(4, createRopePerson);
  expect(share).toBeGreaterThan(0.15);
  expect(share).toBeLessThan(0.4);
});

test("nobody wins by holding or hammering the key", () => {
  const press =
    (isDown: (step: number) => boolean): Trick =>
    () =>
    (_, step) => ({ x: 0, z: 0, jump: isDown(step), shove: false });
  expect(countWins(4, () => press(() => true))).toBeLessThan(0.02);
  expect(countWins(4, () => press((step) => step % 2 === 0))).toBeLessThan(
    0.02,
  );
  // Not even somebody with a perfect beat who never looks.
  expect(countWins(4, () => press((step) => step % 42 < 3))).toBeLessThan(0.02);
});
