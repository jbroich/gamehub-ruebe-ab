import { expect, test } from "vitest";
import { lastOrder } from "../src/server/minigames/last-order.ts";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import {
  bellStep,
  lastOrder as numbers,
  type LastOrderDetails,
} from "../src/shared/minigames/last-order.ts";
import { idle, type Input } from "../src/shared/movement.ts";
import { playWithBots, type PlayedRound } from "./play-with-bots.ts";

const range = (count: number) => Array.from({ length: count }, (_, i) => i);
const sum = (values: readonly number[]) =>
  values.reduce((total, value) => total + value, 0);

const play = (
  seed: number,
  strengths: readonly BotStrength[],
  inputs: Record<number, Input> = {},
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

test.each([2, 3, 4, 5, 6])("everybody has something to do (%i)", (count) => {
  const rounds = range(25).map((seed) => play(seed, equals(count)));
  const served: number[] = [];
  for (const round of rounds) {
    expect(round.rules.isOver).toBe(true);
    expect(round.rules.rank().flat().toSorted()).toEqual(range(count));
    expect(round.seconds).toBeGreaterThan(numbers.bellSeconds);
    expect(round.seconds).toBeLessThanOrEqual(numbers.seconds);
    const early = detailsOf(round).services.filter(
      ({ step }) => step <= bellStep,
    );
    served.push(early.length / count);
  }
  // Enough to change plans several times, and not just running.
  expect(sum(served) / served.length).toBeGreaterThan(1.8);
  expect(sum(served) / served.length).toBeLessThan(6);
});

test.each([2, 4, 6])("no place at the start is better (%i)", (count) => {
  const rounds = range(150).map((seed) => play(seed, equals(count)));
  for (const share of countWins(rounds, count)) {
    expect(share * count).toBeGreaterThan(0.6);
    expect(share * count).toBeLessThan(1.45);
  }
});

test("until the bell rings, nobody has won", () => {
  let changed = 0;
  const count = 60;
  for (const seed of range(count)) {
    const round = play(seed, equals(4));
    const before = range(4).map((position) =>
      sum(
        detailsOf(round)
          .services.filter(
            ({ by, step }) => by === position && step <= bellStep,
          )
          .map(({ points }) => points),
      ),
    );
    const leader = before.indexOf(Math.max(...before));
    if (round.rules.rank()[0]?.includes(leader) !== true) changed++;
  }
  expect(changed / count).toBeGreaterThan(0.25);
  // But whoever has worked before still has an advantage.
  expect(changed / count).toBeLessThan(0.75);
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
