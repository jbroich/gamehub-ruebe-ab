import { expect, test } from "vitest";
import { bulkyWaste } from "../src/server/minigames/bulky-waste.ts";
import {
  type BulkyWasteDetails,
  findRadius,
  findYard,
  isInOnePiece,
  isJunk,
} from "../src/shared/minigames/bulky-waste.ts";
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

test("most things are caught, somebody always gets hurt, and it stays open", () => {
  const games = playCrowds(bulkyWaste, 30);
  const counts = games.map(({ details }) => {
    const known = details as BulkyWasteDetails[];
    const hits = known.flatMap(({ lastHits }) => lastHits);
    const caught = known.flatMap(({ drops }) =>
      drops.flatMap(({ id, taken }) => (taken ? [id] : [])),
    );
    return { hits: new Set(hits).size, caught: new Set(caught).size };
  });
  expect(findAverage(counts.map(({ hits }) => hits))).toBeGreaterThan(4);
  expect(findAverage(counts.map(({ caught }) => caught))).toBeGreaterThan(12);
  expect(findShareOfTurns(games)).toBeGreaterThan(0.2);
});

test.each([2, 6])("no place at the start decides who wins (%i)", (count) => {
  expectFairPlaces(bulkyWaste, count);
});

test("a stronger bot wins more often", () => {
  expectStrengthToCount(bulkyWaste);
});

const lazy: readonly (readonly [string, (step: number) => Partial<Input>])[] = [
  ["stands still", () => ({})],
  ["holds one key", () => ({ x: 1 })],
  ["hammers the other one", (step) => ({ shove: step % 2 === 0 })],
];

test.each(lazy)("whoever only %s does not win", (_, press) => {
  const trick = () => (): ReturnType<Trick> => (_, step) => ({
    ...idle,
    ...press(step),
  });
  expect(countWins(4, 40, trick)).toBeLessThan(4);
});

/** So late, somebody sees what happens. */
const reaction = 9;

/**
 * Goes to the closest good thing and away from every shadow, sees all of it a
 * bit late, and presses a wrong key now and then.
 */
function createPerson(position: number, seed: number): Trick {
  return (rules) => {
    const random = createRandom(17 * seed + 3);
    const memory: { pawns: readonly Pawn[]; details: BulkyWasteDetails }[] = [];
    let wrong: Input = idle;
    let wrongUntil = 0;
    return (pawns, step) => {
      memory.push({ pawns, details: rules.details as BulkyWasteDetails });
      if (memory.length > reaction) memory.shift();
      const me = pawns[position] as Pawn;
      const [seen] = memory;
      if (!seen) return idle;
      const { drops, loose, figureCount } = seen.details;
      if (step % 15 === 0 && random() < 0.06) {
        const pick = () => Math.floor(random() * 3) - 1;
        wrong = { ...idle, x: pick(), z: pick() };
        wrongUntil = step + 8;
      }
      if (step < wrongUntil) return wrong;
      const wayTo = (place: { x: number; z: number }) =>
        Math.hypot(place.x - me.x, place.z - me.z);
      const danger = drops.find(
        (drop) =>
          isJunk(drop.kind) &&
          drop.landsAt >= step &&
          drop.landsAt - step < 26 &&
          wayTo(drop) < findRadius(drop.kind, figureCount) + 0.45,
      );
      if (danger) return leave(danger, me, figureCount);
      const goals = [
        ...drops.filter(
          (drop) =>
            !isJunk(drop.kind) && !drop.taken && isInOnePiece(drop, step),
        ),
        ...loose,
      ];
      const rate = (goal: { x: number; z: number }) => {
        const isTaken = seen.pawns.some(
          (pawn, index) =>
            index !== position &&
            Math.hypot(pawn.x - goal.x, pawn.z - goal.z) < wayTo(goal),
        );
        return wayTo(goal) + (isTaken ? 1.5 : 0);
      };
      const [goal] = goals.toSorted((one, other) => rate(one) - rate(other));
      const isClose = seen.pawns.some(
        (pawn, index) => index !== position && wayTo(pawn) < 1.6,
      );
      const shove = isClose && random() < 0.05;
      return { ...(goal ? walkTo(goal, me, 0.25) : idle), shove };
    };
  };
}

function leave(danger: { x: number; z: number }, me: Pawn, count: number) {
  const { halfWidth, halfDepth } = findYard(count);
  const [x, z] = [me.x - danger.x, me.z - danger.z];
  const length = Math.hypot(x, z) || 1;
  const goal = { x: me.x + (x / length) * 2, z: me.z + (z / length) * 2 };
  if (Math.abs(goal.x) > halfWidth) {
    return walkTo({ x: me.x, z: me.z + (me.z > 0 ? -3 : 3) }, me, 0.05);
  }
  if (Math.abs(goal.z) > halfDepth) {
    return walkTo({ x: me.x + (me.x > 0 ? -3 : 3), z: me.z }, me, 0.05);
  }
  return walkTo(goal, me, 0.05);
}

function walkTo(goal: { x: number; z: number }, me: Pawn, reach: number) {
  const direction = (missing: number) =>
    Math.abs(missing) < reach ? 0 : Math.sign(missing);
  return { ...idle, x: direction(goal.x - me.x), z: direction(goal.z - me.z) };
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
    const { rules } = playWithBots(bulkyWaste, seed, line, {
      [position]: createTrick(position, seed),
    });
    if (rules.rank()[0]?.includes(position)) wins++;
  }
  return wins;
}

test.each([4, 6])("a person has the chances of a bot (%i)", (count) => {
  const share = countWins(count, 100, createPerson) / 100;
  expect(share).toBeGreaterThan(0.4 / count);
  expect(share).toBeLessThan(2 / count);
});
