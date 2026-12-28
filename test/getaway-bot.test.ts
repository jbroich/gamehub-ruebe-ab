import { expect, test, vi } from "vitest";
import { getaway } from "../src/server/minigames/getaway.ts";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import {
  type GetawayDetails,
  getaway as rules,
  Road,
} from "../src/shared/minigames/getaway.ts";
import { idle, type Input, stepsPerSecond } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { range } from "./bots.ts";

vi.setConfig({ testTimeout: 60_000 });

interface Side {
  readonly strength?: BotStrength;
  /** What somebody does instead of a bot, by their seat. */
  play?(seat: number, step: number): Input | undefined;
}

/** One side plays like this, the other one like average bots. */
function compete(figureCount: number, { strength, play }: Side, count = 100) {
  let wins = 0;
  let turnedLate = 0;
  for (const seed of range(count)) {
    const random = createRandom(seed * 7919 + 13);
    const { rules: round, createBot } = getaway.create({ figureCount, random });
    const details = round.details as GetawayDetails;
    const road = new Road(details);
    const side = seed % 2;
    const crew = details.crews[side] ?? [];
    const bots = range(figureCount).map((position) =>
      createBot({
        position,
        strength: crew.includes(position) ? (strength ?? "AVERAGE") : "AVERAGE",
        random,
      }),
    );
    let { pawns } = round;
    let lateLeader: number | undefined;
    for (let step = 1; !round.isOver; step++) {
      const seen = pawns;
      const inputs = bots.map((steer, position) => {
        const own = steer(seen, step);
        const seat = crew.indexOf(position);
        return (seat >= 0 ? play?.(seat, step) : undefined) ?? own;
      });
      pawns = round.step(seen, inputs, step);
      if (step === rules.duration - 10 * stepsPerSecond) {
        lateLeader = road.findLeader(pawns);
      }
    }
    const winner = road.findLeader(pawns);
    if (winner === side) wins++;
    if (winner !== lateLeader) turnedLate++;
  }
  return { wins: wins / count, turnedLate: turnedLate / count };
}

test.each([4, 6])(
  "both vans have the same chances until the end (%i)",
  (count) => {
    const { wins, turnedLate } = compete(count, {}, 160);
    expect(wins).toBeGreaterThan(0.38);
    expect(wins).toBeLessThan(0.62);
    expect(turnedLate).toBeGreaterThan(0.17);
  },
);

test("the stronger crew wins more often", () => {
  expect(compete(4, { strength: "STRONG" }).wins).toBeGreaterThan(0.6);
  expect(compete(4, { strength: "WEAK" }).wins).toBeLessThan(0.4);
});

const hammer = (step: number): Input => ({ ...idle, jump: step % 4 < 2 });

test("whoever does not look has no advantage", () => {
  // Throwing whenever there is a barrel.
  const mashing = compete(4, {
    play: (seat, step) => (seat > 0 ? hammer(step) : undefined),
  });
  expect(mashing.wins).toBeLessThan(0.6);
  // The same without steering.
  const asleep = compete(4, {
    play: (seat, step) => (seat > 0 ? hammer(step) : idle),
  });
  expect(asleep.wins).toBeLessThan(0.25);
});
