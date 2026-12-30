import { describe, expect, test, vi } from "vitest";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import { trayRide } from "../src/server/minigames/tray-ride.ts";
import {
  readTray,
  type TrayRun,
  wayOf,
} from "../src/shared/minigames/tray-ride.ts";
import { idle } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { countWins, mixStrengths, playRound, range } from "./bots.ts";
import { expectStrengthToCount } from "./crowd.ts";
import { playWithBots, type Trick } from "./play-with-bots.ts";
import { createPerson, type Habits, thirdTime } from "./tray-rider.ts";

/** Whole races take a while on a busy computer. */
vi.setConfig({ testTimeout: 60_000 });

const equals = (count: number) =>
  range(count).map((): BotStrength => "AVERAGE");

test("races last half a minute, and the gang stays together", () => {
  for (const seed of range(30)) {
    const figureCount = 2 + (seed % 5);
    const spreads: number[] = [];
    let crashes = 0;
    const { seconds, ranking } = playRound({
      game: trayRide,
      seed,
      strengths: mixStrengths(figureCount, seed),
      watch: (pawns, before) => {
        const ways = pawns.map(wayOf);
        spreads.push(Math.max(...ways) - Math.min(...ways));
        pawns.forEach((pawn, position) => {
          const last = before[position];
          if (readTray(pawn).crash && last && !readTray(last).crash) crashes++;
        });
      },
    });
    expect(seconds).toBeGreaterThan(23);
    expect(seconds).toBeLessThan(40);
    expect(ranking.flat().toSorted()).toEqual(range(figureCount));
    // All of them fit into one picture, almost all of the time.
    const wide = spreads.filter((spread) => spread > 17).length;
    expect(wide / spreads.length).toBeLessThan(0.25);
    // Everybody flies off now and then, but nobody all the time.
    expect(crashes / figureCount).toBeGreaterThan(0.6);
    expect(crashes / figureCount).toBeLessThan(6);
  }
});

test.each([4, 6])("no place at the start decides who wins (%i)", (count) => {
  const rounds = range(90).map((seed) => {
    const { ranking, start } = playRound({
      game: trayRide,
      seed,
      strengths: equals(count),
    });
    const places = range(count).toSorted(
      (one, other) => (start[one]?.x ?? 0) - (start[other]?.x ?? 0),
    );
    return {
      ranking: ranking.map((group) =>
        group.map((position) => places.indexOf(position)),
      ),
    };
  });
  for (const share of countWins(rounds, count)) {
    expect(share).toBeGreaterThan(0.4 / count);
    expect(share).toBeLessThan(1.8 / count);
  }
});

test("a stronger bot wins more often", () => {
  expectStrengthToCount(trayRide, 60);
});

/** How often somebody wins against average bots, from 0 to 1. */
function findShare(count: number, createTrick: (seed: number) => Trick) {
  const games = 60;
  let wins = 0;
  for (const seed of range(games)) {
    const position = seed % count;
    const tricks = { [position]: createTrick(seed) };
    const { rules } = playWithBots(trayRide, seed + 1, equals(count), tricks);
    if (rules.rank()[0]?.includes(position)) wins++;
  }
  return wins / games;
}

const play =
  (count: number, habits: Habits) =>
  (seed: number): Trick =>
  (rules) => {
    const { run } = rules as typeof rules & { run: TrayRun };
    return createPerson(run, seed % count, createRandom(7000 + seed), habits);
  };

describe("somebody at the keyboard", () => {
  test.each([4, 6])("has the same chance as a bot (%i)", (count) => {
    const share = findShare(count, play(count, thirdTime));
    expect(share).toBeGreaterThan(0.7 / count);
    expect(share).toBeLessThan(2.4 / count);
  });

  test("wins now and then in the very first race", () => {
    const beginner: Habits = {
      reaction: 10,
      error: 0.8,
      forgets: 0.14,
      errs: 0.16,
      rams: 0.005,
      dares: 0.03,
    };
    expect(findShare(4, play(4, beginner))).toBeGreaterThan(0.05);
  });

  test.each([
    { name: "does nothing", input: () => idle },
    { name: "holds one key", input: () => ({ ...idle, x: 1 }) },
    {
      name: "only rams",
      input: (step: number) => ({ ...idle, jump: step % 6 < 3 }),
    },
    {
      name: "hammers everything",
      input: (step: number) => ({
        ...idle,
        x: step % 14 < 7 ? 1 : -1,
        jump: step % 6 < 3,
      }),
    },
  ])("loses who $name", ({ input }) => {
    const share = findShare(4, () => () => (_, step) => input(step));
    expect(share).toBeLessThan(0.2);
  });
});
