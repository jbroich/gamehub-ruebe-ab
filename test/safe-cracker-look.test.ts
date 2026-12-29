import { describe, expect, test } from "vitest";
import type { Moment } from "../src/client/minigames/moment.ts";
import { needleAngleAt } from "../src/client/minigames/safe-cracker/flat-picture.ts";
import { Locks } from "../src/client/minigames/safe-cracker/locks.ts";
import { safeCracker } from "../src/client/minigames/safe-cracker/safe-cracker.ts";
import {
  createCrackers,
  safeCracker as safeCrackerRules,
  type SafeCrackerDetails,
} from "../src/shared/minigames/safe-cracker.ts";
import { createPawn, type Pawn } from "../src/shared/movement.ts";

const details: SafeCrackerDetails = {
  opened: [
    { count: 1, at: 70 },
    { count: 2, at: 90 },
  ],
  catches: [null, 40],
  wins: [],
};

const dialAt = (turned: number, spin = 0): Pawn => ({
  ...createPawn(0, 0),
  dial: { turned, spin },
});

describe("the locks on a page", () => {
  test("a needle trembles only close to the place", () => {
    const locks = new Locks(details, { position: 1 });
    expect(locks.trembleOf(1, 40)).toBe(1);
    expect(locks.hasCaughtAt(1, dialAt(41))).toBe(true);
    // Not as long as the dial still turns
    expect(locks.hasCaughtAt(1, dialAt(41, 20))).toBe(false);
    expect(locks.trembleOf(1, 60)).toBe(0);
    expect(locks.trembleOf(0, 40)).toBe(0);
    expect(locks.hasCaughtAt(0, dialAt(40))).toBe(false);
    locks.update({ ...details, catches: [null, null] });
    expect(locks.trembleOf(1, 40)).toBe(0);
  });

  test("whoever watches sees the bolts and both needles", () => {
    const locks = new Locks(details);
    expect(locks.own).toBe(-1);
    expect([locks.countOf(0), locks.countOf(1)]).toEqual([1, 2]);
    expect(locks.openedAt(1)).toBe(90);
    expect(locks.trembleOf(1, 40)).toBe(1);
    const fresh = new Locks({ ...details, opened: [{ count: 0, at: 0 }] });
    expect(fresh.openedAt(0)).toBeUndefined();
  });
});

test("the needle rests to the left and trembles more the closer it is", () => {
  const spreadAt = (tremble: number) => {
    const angles = Array.from({ length: 60 }, (_, step) =>
      needleAngleAt(tremble, step),
    );
    const [low, high] = [Math.min(...angles), Math.max(...angles)];
    return { middle: (low + high) / 2, width: high - low };
  };
  const [silent, faint, loud] = [spreadAt(0), spreadAt(0.3), spreadAt(1)];
  expect(silent.width).toBe(0);
  expect(faint.width).toBeGreaterThan(0.1);
  expect(loud.width).toBeGreaterThan(faint.width);
  expect(faint.middle).toBeGreaterThan(silent.middle);
  expect(loud.middle).toBeGreaterThan(faint.middle);
  // Once the bolt has caught, the needle stands still at the other end.
  expect(needleAngleAt(1, 7, true)).toBe(needleAngleAt(0.8, 19, true));
  expect(needleAngleAt(1, 7, true)).toBeGreaterThan(loud.middle);
});

test("the page tells how many bolts and how many safes are open", () => {
  const game = safeCracker.start(details, 2, { position: 0 });
  const moment: Moment = {
    phase: "PLAYING",
    startsIn: 0,
    step: 100,
    seenStep: 96,
    pawns: createCrackers(),
    winners: [],
  };
  const describeAll = (changes: Partial<Moment> = {}) =>
    [0, 1].map((position) =>
      game.describePawn(position, { ...moment, ...changes }),
    );
  expect(game.readMeter(moment)).toEqual({
    value: "0:0",
    caption: "2 Tresore gewinnen",
  });
  expect(describeAll()).toEqual(["1 Bolzen auf", "2 Bolzen auf"]);
  expect(describeAll({ phase: "RANKING", winners: [1] })).toEqual([
    "hört die Sirene",
    "steinreich",
  ]);

  game.update({ ...details, wins: [{ step: 90, winner: 1, reason: "OPEN" }] });
  const names = ["Mia", "Jonas"];
  const later = { ...moment, seenStep: 110 };
  expect(game.readScore?.(1, later)).toEqual({ value: 1, goal: 2 });
  expect(describeAll(later)).toEqual(["hört die Sirene", "räumt ab"]);
  expect(game.readBreak?.(later, names)).toMatchObject({
    title: "Punkt für Jonas!",
    reason: "Jonas hat alle 3 Bolzen auf.",
    outlook: "Jonas fehlt noch ein Punkt.",
    winner: 1,
  });
  const over = { ...moment, seenStep: 90 + safeCrackerRules.breakSteps + 1 };
  expect(game.readBreak?.(over, names)).toBeUndefined();
});
