import { expect, test, vi } from "vitest";
import { forklift } from "../src/server/minigames/forklift.ts";
import type { BotStrength } from "../src/server/minigames/minigame.ts";
import {
  CrateYard,
  type ForkliftDetails,
  forklift as rules,
} from "../src/shared/minigames/forklift.ts";
import { idle, type Input, stepsPerSecond } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { range } from "./bots.ts";

vi.setConfig({ testTimeout: 120_000 });

interface Side {
  readonly strength?: BotStrength;
  /** What somebody does instead of a bot, by their seat. */
  play?(seat: number, step: number): Input | undefined;
}

/** One side plays like this, the other one like average bots. */
function compete(figureCount: number, { strength, play }: Side, count: number) {
  let wins = 0;
  let turnedLate = 0;
  let longestRest = 0;
  for (const seed of range(count)) {
    const random = createRandom(seed * 7919 + 13);
    const { rules: round, createBot } = forklift.create({
      figureCount,
      random,
    });
    const details = round.details as ForkliftDetails;
    const yard = new CrateYard(details);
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
    /** Where everybody was when they last got anywhere. */
    const rests = pawns.map(({ x, z }) => ({ x, z, step: 0 }));
    const findLeader = () => {
      const [first = 0, second = 0] = yard.countCrates(pawns);
      return first === second ? undefined : first > second ? 0 : 1;
    };
    let lateLeader: number | undefined;
    for (let step = 1; !round.isOver; step++) {
      const seen = pawns;
      const inputs = bots.map((steer, position) => {
        const own = steer(seen, step);
        const seat = crew.indexOf(position);
        return (seat >= 0 ? play?.(seat, step) : undefined) ?? own;
      });
      pawns = round.step(seen, inputs, step);
      for (const [driver = 0, , carrier = driver] of details.crews) {
        for (const position of [driver, carrier]) {
          const [pawn, rest] = [pawns[position], rests[position]];
          if (!pawn || !rest) continue;
          if (Math.hypot(pawn.x - rest.x, pawn.z - rest.z) > 0.5) {
            rests[position] = { x: pawn.x, z: pawn.z, step };
          } else longestRest = Math.max(longestRest, step - rest.step);
        }
      }
      if (step === rules.duration - 10 * stepsPerSecond) {
        lateLeader = findLeader();
      }
    }
    const winner = findLeader();
    if (winner === side) wins++;
    if (winner !== lateLeader) turnedLate++;
  }
  return {
    wins: wins / count,
    turnedLate: turnedLate / count,
    longestRest: longestRest / stepsPerSecond,
  };
}

test.each([4, 6])(
  "fair, open until the end, and nobody gets stuck (%i)",
  (count) => {
    const { wins, turnedLate, longestRest } = compete(count, {}, 120);
    expect(wins).toBeGreaterThan(0.37);
    expect(wins).toBeLessThan(0.63);
    expect(turnedLate).toBeGreaterThan(0.2);
    // Waiting for whoever works the fork is fine, but not for longer.
    expect(longestRest).toBeLessThan(6);
  },
);

test("the stronger crew wins more often", () => {
  expect(compete(4, { strength: "STRONG" }, 60).wins).toBeGreaterThan(0.6);
  expect(compete(6, { strength: "WEAK" }, 60).wins).toBeLessThan(0.4);
});

test("whoever only presses up and down has no advantage", () => {
  const hammer = (step: number): Input => ({
    ...idle,
    z: step % 30 < 15 ? -1 : 1,
  });
  const { wins } = compete(
    4,
    { play: (seat, step) => (seat === 1 ? hammer(step) : undefined) },
    60,
  );
  expect(wins).toBeLessThan(0.4);
});
