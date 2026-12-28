import { expect, test } from "vitest";
import { Alarm, findFalls } from "../src/client/minigames/alarm.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import { createPawn, type Pawn } from "../src/shared/movement.ts";

function momentOf(
  pawns: readonly Pawn[],
  phase: Moment["phase"] = "PLAYING",
): Moment {
  return { phase, startsIn: 0, step: 9, seenStep: 9, pawns, winners: [] };
}

test("warns once, and again only after the danger was over", () => {
  const alarm = new Alarm({
    isNear: ({ x }) => x < -3,
    isOver: ({ x }) => x > -1,
    text: "Obacht!",
  });
  const warnAt = (x: number) =>
    alarm.findWarnings(momentOf([createPawn(5, 0), createPawn(x, 0)]));
  const warning = { kind: "WARN", position: 1, text: "Obacht!" };
  expect(warnAt(0)).toEqual([]);
  expect(warnAt(-3.1)).toEqual([warning]);
  // Back and forth over the line is still the same danger.
  expect([-2.9, -3.1, -2.9, -3.1].flatMap(warnAt)).toEqual([]);
  expect([-0.5, -3.1].flatMap(warnAt)).toEqual([warning]);
});

test("leaves everybody alone who is out, or whose game has not begun", () => {
  const danger = { isNear: () => true, isOver: () => false, text: "Obacht!" };
  const pawn = createPawn(0, 0);
  const warn = (moment: Moment) => new Alarm(danger).findWarnings(moment);
  expect(warn(momentOf([{ ...pawn, y: -1 }]))).toEqual([]);
  expect(warn(momentOf([pawn], "COUNTDOWN"))).toEqual([]);
  expect(warn(momentOf([pawn]))).toHaveLength(1);
});

test("tells a fall in the moment it begins", () => {
  const pawn = createPawn(0, 0);
  const [standing, falling, deeper] = [0, -0.1, -4].map((y) =>
    momentOf([pawn, { ...pawn, y }]),
  ) as [Moment, Moment, Moment];
  expect(findFalls(falling, standing, "Abgang!")).toEqual([
    { kind: "LOSE", position: 1, text: "Abgang!" },
  ]);
  expect(findFalls(deeper, falling, "Abgang!")).toEqual([]);
});
