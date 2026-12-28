import { expect, test } from "vitest";
import { Locks } from "../../src/client/minigames/safe-cracker/locks.ts";
import { createSafeCrackerSounds } from "../../src/client/minigames/safe-cracker/sounds.ts";
import {
  createCrackers,
  type SafeCrackerDetails,
  safeCracker,
} from "../../src/shared/minigames/safe-cracker.ts";
import type { Pawn } from "../../src/shared/movement.ts";
import { listenToGame } from "./listen-to-game.ts";

const locked: SafeCrackerDetails = {
  opened: [
    { count: 0, at: 0 },
    { count: 0, at: 0 },
  ],
};

/** Both figures, with this dial for one of them. */
function turnTo(turned: number, position = 0, spin = 10): Pawn[] {
  return createCrackers().map((pawn, index) =>
    index === position ? { ...pawn, dial: { turned, spin } } : pawn,
  );
}

/** Turns a dial from one mark to another, and says what was heard. */
function turnPast(
  marks: readonly number[],
  { catchesAt, position = 0, own = 0 }: Partial<Record<string, number>>,
) {
  const secrets = {
    position: own,
    ...(catchesAt !== undefined && { catchesAt }),
  };
  const locks = new Locks(locked, own < 0 ? undefined : secrets);
  const show = listenToGame(
    createSafeCrackerSounds(locks),
    turnTo((marks[0] ?? 0) - 0.5, position),
    own,
  );
  return marks.map((mark) => {
    const heard = show({ pawns: turnTo(mark + 0.5, position) });
    return { played: heard.played, kept: heard.kept };
  });
}

const marksFrom = (from: number, count: number) =>
  Array.from({ length: count }, (_, index) => from + index);

test("every mark of the dial ticks once", () => {
  const heard = turnPast(marksFrom(20, 5), {});
  const names = heard.map(({ played }) => played.map(({ name }) => name));
  expect(names).toEqual(names.map(() => ["Tresorknacker tick"]));
  expect(names).toHaveLength(5);
});

test("close to the catch, the marks sound different", () => {
  const [, tick] = turnPast([38, 39], { catchesAt: 40 });
  expect(tick?.played.map(({ name }) => name)).toEqual([
    "Tresorknacker tick at the catch",
  ]);
  expect(tick?.kept.map(({ name }) => name)).toEqual(["Tresorknacker needle"]);
});

test("the lock catches once the dial stands still in the right place", () => {
  const locks = new Locks(locked, { position: 0, catchesAt: 40 });
  const show = listenToGame(createSafeCrackerSounds(locks), turnTo(40.2));
  expect(show({ pawns: turnTo(40.4) }).names).toEqual([]);
  const { names } = show({ pawns: turnTo(40.4, 0, 0) });
  expect(names).toEqual(["Tresorknacker catch"]);
  expect(show({}).names).toEqual([]);
});

test("the page knows earlier where the catch is, but nobody hears it", () => {
  const { tellReach, noticeable } = safeCracker;
  const marks = marksFrom(40 - tellReach, tellReach - noticeable - 1);
  const known = turnPast(marks, { catchesAt: 40 });
  expect(known).toEqual(turnPast(marks, {}));
});

test("nobody hears anything about the safe of the other one", () => {
  const marks = marksFrom(34, 12);
  const other = { position: 1, catchesAt: 40 };
  expect(turnPast(marks, other)).toEqual(turnPast(marks, { position: 1 }));
  const heard = turnPast(marks, { position: 1, own: -1 });
  const names = heard.flatMap(({ played }) => played.map(({ name }) => name));
  expect(new Set(names)).toEqual(new Set(["Tresorknacker tick"]));
});

test("a bolt springs open once, and in the end the door does", () => {
  const locks = new Locks(locked, { position: 0 });
  const pawns = createCrackers();
  const show = listenToGame(createSafeCrackerSounds(locks), pawns);
  expect(show({ step: 10 }).names).toEqual([]);
  const [, other] = locked.opened;
  locks.update({ opened: [{ count: 1, at: 11 }, other] } as SafeCrackerDetails);
  expect(show({ step: 12 }).names).toEqual(["Tresorknacker bolt"]);
  expect(show({ step: 13 }).names).toEqual([]);
  const end = show({ step: 14, phase: "RANKING", winners: [0] });
  expect(end.names).toEqual(["Tresorknacker door"]);
  expect(end.loops).toEqual(["Tresorknacker alarm"]);
  expect(show({ step: 15 }).names).toEqual([]);
});

test("without a winner, no door opens", () => {
  const sounds = createSafeCrackerSounds(new Locks(locked));
  const show = listenToGame(sounds, createCrackers(), -1);
  const { names, loops } = show({ phase: "RANKING", winners: [0, 1] });
  expect([...names, ...loops]).toEqual([]);
});
