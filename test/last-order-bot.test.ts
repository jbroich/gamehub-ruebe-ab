import { expect, test } from "vitest";
import { lastOrder } from "../src/server/minigames/last-order.ts";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import {
  bellStep,
  lastOrder as numbers,
  type LastOrderDetails,
  listMissing,
  planKitchen,
} from "../src/shared/minigames/last-order.ts";
import { bodyRadius, idle, type Input } from "../src/shared/movement.ts";
import {
  playWithBots,
  type PlayedRound,
  type Trick,
} from "./play-with-bots.ts";

const range = (count: number) => Array.from({ length: count }, (_, i) => i);
const sum = (values: readonly number[]) =>
  values.reduce((total, value) => total + value, 0);

const play = (
  seed: number,
  strengths: readonly BotStrength[],
  inputs: Record<number, Input | Trick> = {},
) => playWithBots(lastOrder, seed, strengths, inputs);
const equals = (count: number, strength: BotStrength = "AVERAGE") =>
  range(count).map(() => strength);
const detailsOf = ({ rules }: PlayedRound) => rules.details as LastOrderDetails;

/** A shared victory only counts as a part of one. */
function countWins(rounds: readonly PlayedRound[], count: number): number[] {
  const wins = range(count).map(() => 0);
  for (const { rules } of rounds) {
    const [best = []] = rules.rank();
    for (const winner of best)
      wins[winner] = (wins[winner] ?? 0) + 1 / best.length;
  }
  return wins.map((won) => won / rounds.length);
}

test.each([2, 3, 4, 5, 6])("everybody gets something done (%i)", (count) => {
  const rounds = range(25).map((seed) => play(seed, equals(count)));
  const points = rounds.flatMap((round) => {
    expect(round.rules.isOver).toBe(true);
    expect(round.rules.rank().flat().toSorted()).toEqual(range(count));
    expect(round.seconds).toBe(numbers.seconds);
    return detailsOf(round).points;
  });
  expect(sum(points) / points.length).toBeGreaterThan(1.8);
  expect(sum(points) / points.length).toBeLessThan(6);
});

test.each([2, 4, 6])("no counter is better than another (%i)", (count) => {
  const rounds = range(150).map((seed) => play(seed, equals(count)));
  for (const share of countWins(rounds, count)) {
    expect(share * count).toBeGreaterThan(0.6);
    expect(share * count).toBeLessThan(1.45);
  }
});

test("it matters how good a cook is", () => {
  const strengths: BotStrength[] = ["STRONG", "WEAK", "WEAK", "WEAK"];
  const [strong = 0] = countWins(
    range(40).map((seed) => play(seed, strengths)),
    4,
  );
  expect(strong).toBeGreaterThan(0.45);
});

test("nobody wins by standing around", () => {
  for (const lazy of [idle, { ...idle, shove: true }]) {
    const rounds = range(12).map((seed) => play(seed, equals(4), { 0: lazy }));
    expect(countWins(rounds, 4)[0]).toBeLessThan(0.05);
  }
});

/**
 * Somebody who plays for the third time: sees everything a bit late, thinks
 * before they run, and never shoves nor steals.
 */
const peaceful: Trick = (rules) => {
  const read = () => rules.details as LastOrderDetails;
  const { crates, counters, halfWidth, halfDepth } = planKitchen(
    read().figureCount,
  );
  let known = "";
  let waitsUntil = 0;
  return (pawns, step) => {
    const me = pawns[0];
    if (!me) return idle;
    const details = read();
    const carried = details.carried[0] ?? null;
    const missing = listMissing(details, 0);
    const news = `${carried}/${missing.join()}`;
    if (news !== known) {
      known = news;
      waitsUntil = step + (carried === null ? 20 : 12);
    }
    if (step < waitsUntil) return idle;
    const [goal] =
      carried === null
        ? missing
            .flatMap((kind) => crates[kind] ?? [])
            .toSorted(
              (one, other) =>
                Math.hypot(one.x - me.x, one.z - me.z) -
                Math.hypot(other.x - me.x, other.z - me.z),
            )
        : counters;
    if (!goal) return idle;
    const farX = halfWidth - bodyRadius;
    const x = Math.max(-farX, Math.min(farX, goal.x)) - me.x;
    const z = Math.max(bodyRadius - halfDepth, goal.z) - me.z;
    const way = Math.hypot(x, z);
    if (way < 0.1) return idle;
    return { ...idle, x: Math.round(x / way), z: Math.round(z / way) };
  };
};

test.each([4, 6])("nobody has to shove or to steal (%i)", (count) => {
  const rounds = range(100).map((seed) =>
    play(seed, equals(count), { 0: peaceful }),
  );
  const [share = 0] = countWins(rounds, count);
  expect(share * count).toBeGreaterThan(0.8);
});

test("the last ten seconds can still change everything", () => {
  const count = 60;
  let changed = 0;
  for (const seed of range(count)) {
    let leaders: readonly number[] = [];
    const round = play(seed, equals(4), {
      // Looks at the ranking when the bell rings, and else plays like a bot.
      0: (rules) => {
        const steer = peaceful(rules);
        return (pawns, step) => {
          if (step === bellStep) leaders = rules.rank()[0] ?? [];
          return steer(pawns, step);
        };
      },
    });
    const winners = round.rules.rank()[0] ?? [];
    if (winners.join() !== leaders.join()) changed++;
  }
  expect(changed / count).toBeGreaterThan(0.25);
});
