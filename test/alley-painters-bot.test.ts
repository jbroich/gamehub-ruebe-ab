import { expect, test } from "vitest";
import { alleyPainters } from "../src/server/minigames/alley-painters.ts";
import {
  type AlleyPaintersDetails,
  createAlleyPaintersRules,
  findEmptySteps,
  findShares,
  findSmear,
} from "../src/shared/minigames/alley-painters.ts";
import { idle, type Input, type Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import {
  expectFairPlaces,
  expectStrengthToCount,
  findAverage,
  findShareOfTurns,
  playCrowds,
} from "./crowd.ts";
import { playWithBots, type Trick } from "./play-with-bots.ts";

test("the alley gets full, somebody always gets wet, and it stays open", () => {
  const games = playCrowds(alleyPainters, 24);
  const wet = games.map(
    ({ states }) =>
      states.filter((pawns, index) =>
        pawns.some((pawn, position) => {
          const before = findSmear(states[index - 1]?.[position])?.steps ?? 0;
          return (findSmear(pawn)?.steps ?? 0) > before;
        }),
      ).length,
  );
  expect(findAverage(wet)).toBeGreaterThan(3);
  const painted = games.map(({ rules }) => {
    const { report } = rules.details as AlleyPaintersDetails;
    return findShares(report, 4).reduce((sum, share) => sum + share, 0);
  });
  expect(findAverage(painted)).toBeGreaterThan(0.85);
  expect(findShareOfTurns(games)).toBeGreaterThan(0.3);
});

test.each([2, 4, 6])("no place at the start decides who wins (%i)", (count) => {
  expectFairPlaces(alleyPainters, count);
});

test("a stronger bot wins more often", () => {
  expectStrengthToCount(alleyPainters, 60);
});

const lazy: readonly (readonly [string, (step: number) => Partial<Input>])[] = [
  ["holds one key", () => ({ x: 1 })],
  ["hammers the other one", (step) => ({ shove: step % 2 === 0 })],
  [
    "runs in a circle and hammers",
    (step) => ({
      x: [1, 0, -1, 0][Math.floor(step / 40) % 4] ?? 0,
      z: [0, 1, 0, -1][Math.floor(step / 40) % 4] ?? 0,
      shove: step % 2 === 0,
    }),
  ],
];

test.each(lazy)("whoever only %s does not win", (_, press) => {
  expect(
    countWins(4, 40, () => () => (_, step) => ({ ...idle, ...press(step) })),
  ).toBeLessThan(5);
});

/** So late, somebody sees what happens. */
const reaction = 9;

/** Sees everything a bit late, and presses a wrong key now and then. */
function createPerson(position: number, seed: number): Trick {
  return (rules) => {
    const random = createRandom(31 * seed + 7);
    // A page paints along, so everybody always sees all of it.
    const { floor } = rules as ReturnType<typeof createAlleyPaintersRules>;
    const memory: (readonly Pawn[])[] = [];
    let course = { x: 0, z: 0 };
    let until = 0;
    const rate = (me: Pawn, x: number, z: number) => {
      const length = Math.hypot(x, z) || 1;
      const found = [0.6, 1.2, 1.8, 2.4, 3, 3.6].filter((way) => {
        const cell = floor.findCell(
          me.x + (x / length) * way,
          me.z + (z / length) * way,
        );
        return cell >= 0 && floor.colors[cell] !== position + 1;
      });
      return found.length + 2 * random();
    };
    return (pawns, step) => {
      memory.push(pawns);
      if (memory.length > reaction) memory.shift();
      const me = pawns[position] as Pawn;
      if (step >= until) {
        until = step + 14 + 22 * random();
        const all = [-1, 0, 1].flatMap((x) =>
          [-1, 0, 1].map((z) => ({ x, z })),
        );
        const rated = all.map((one) => ({
          one,
          rating: rate(me, one.x, one.z),
        }));
        const [best] = rated.toSorted((a, b) => b.rating - a.rating);
        const isWrong = random() < 0.1;
        const wrong = all[Math.floor(random() * all.length)];
        course = (isWrong ? wrong : best?.one) ?? course;
      }
      const isClose = memory[0]?.some(
        (pawn, index) =>
          index !== position && Math.hypot(pawn.x - me.x, pawn.z - me.z) < 1.6,
      );
      const shove =
        isClose === true && findEmptySteps(me) === 0 && random() < 0.1;
      return { ...idle, ...course, shove };
    };
  };
}

function countWins(
  count: number,
  rounds: number,
  createTrick: (position: number, seed: number) => Trick,
): number {
  let wins = 0;
  for (let seed = 1; seed <= rounds; seed++) {
    const position = seed % count;
    const line = Array.from({ length: count }, () => "AVERAGE" as const);
    const { rules } = playWithBots(alleyPainters, seed, line, {
      [position]: createTrick(position, seed),
    });
    if (rules.rank()[0]?.includes(position)) wins++;
  }
  return wins;
}

test.each([4, 6])("a person has the chances of a bot (%i)", (count) => {
  const share = countWins(count, 80, createPerson) / 80;
  expect(share).toBeGreaterThan(0.4 / count);
  expect(share).toBeLessThan(2 / count);
});
