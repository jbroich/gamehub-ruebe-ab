import { describe, expect, test } from "vitest";
import { floodlight } from "../src/server/minigames/floodlight.ts";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import {
  findYard,
  isDazed,
  readBeam,
  readThief,
} from "../src/shared/minigames/floodlight.ts";
import { idle, type Input, type Pawn } from "../src/shared/movement.ts";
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
    playWithBots(floodlight, seedOf(round), strengths, tricks),
  );
  const isWonByThieves = rounds.filter(({ rules }) => {
    const ranking = rules.rank();
    return ranking.length > 1 && !ranking[0]?.includes(0);
  });
  return {
    thieves: isWonByThieves.length / count,
    averageSeconds:
      rounds.reduce((sum, { seconds }) => sum + seconds, 0) / count,
  };
}

test.each([4, 6])("%i average bots are fair and take long enough", (count) => {
  const result = compare(80, fill(count, "AVERAGE"));
  expect(result.thieves).toBeGreaterThan(0.28);
  expect(result.thieves).toBeLessThan(0.7);
  expect(result.averageSeconds).toBeGreaterThan(24);
  expect(result.averageSeconds).toBeLessThan(38);
});

const press = (way: number) => (Math.abs(way) > 0.25 ? Math.sign(way) : 0);
const steer = (x: number, z: number): Input => ({
  ...idle,
  x: press(x),
  z: press(z),
});

// The owner could not bring anything home, and blocked everybody as a guard.
describe("what people do", () => {
  /** Runs straight ahead, and only dodges what is right in the way. */
  const runStraight =
    (position: number): Trick =>
    () => {
      let begins = 25;
      return (pawns, step) => {
        const own = pawns[position] as Pawn;
        const { piles, safeZ, containers } = findYard(pawns.length);
        const thief = readThief(own);
        // Everybody needs a moment to understand what has happened.
        if (isDazed(thief)) begins = step + 8;
        if (step < begins || thief.liftSteps > 3) return idle;
        const ahead = thief.hasLoot ? 1 : -1;
        const obstacle = containers.find(
          ({ x, z, halfWidth }) =>
            Math.abs(x - own.x) < halfWidth + 0.55 &&
            (z - own.z) * ahead > 0 &&
            Math.abs(z - own.z) < 1.9,
        );
        if (obstacle) return steer(own.x >= obstacle.x ? 1 : -1, 0);
        const [pile] = piles.toSorted(
          (one, other) => Math.abs(one.x - own.x) - Math.abs(other.x - own.x),
        );
        return thief.hasLoot
          ? steer(0, safeZ + 0.6 - own.z)
          : steer((pile?.x ?? 0) - own.x, (pile?.z ?? 0) - own.z);
      };
    };

  test("somebody who simply runs brings their share home", () => {
    const tricks = { 1: runStraight(1) };
    const { thieves } = compare(60, fill(4, "AVERAGE"), tricks);
    expect(thieves).toBeGreaterThan(0.3);
    const all = { 1: runStraight(1), 2: runStraight(2), 3: runStraight(3) };
    expect(compare(60, fill(4, "AVERAGE"), all).thieves).toBeGreaterThan(0.4);
  });

  test("nobody can block the way with a light", () => {
    const camp =
      (
        findPlace: (pawns: readonly Pawn[]) => readonly [number, number],
      ): Trick =>
      () =>
      (pawns) => {
        const { x, z } = readBeam(pawns[0] as Pawn);
        const [goalX, goalZ] = findPlace(pawns);
        return steer(goalX - x, goalZ - z);
      };
    const bots = fill(4, "AVERAGE");
    const onPile = camp((pawns) => {
      const pile = findYard(pawns.length).piles[1];
      return [pile?.x ?? 0, (pile?.z ?? 0) + 0.5];
    });
    expect(compare(20, bots, { 0: onPile }).thieves).toBeGreaterThan(0.85);
    const atStreet = camp(() => [0, 5]);
    expect(compare(20, bots, { 0: atStreet }).thieves).toBeGreaterThan(0.85);
    const nowhere: Trick = () => () => idle;
    expect(compare(20, bots, { 0: nowhere }).thieves).toBeGreaterThan(0.85);
  });
});
