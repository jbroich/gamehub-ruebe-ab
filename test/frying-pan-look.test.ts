import { describe, expect, test } from "vitest";
import { findHeat } from "../src/client/minigames/frying-pan/flat-picture.ts";
import { fryingPan } from "../src/client/minigames/frying-pan/frying-pan.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import {
  createFryingPanPawns,
  type FryingPanDetails,
  isGlowing,
  waves,
} from "../src/shared/minigames/frying-pan.ts";
import { hasFallen } from "../src/shared/movement.ts";
import { range } from "./duel.ts";

const spot = { x: 2, z: 1, radius: 0.7, room: 2 };
const details: FryingPanDetails = {
  figureCount: 3,
  spots: [[spot, { x: -3, z: 0, radius: 0.5, room: 1 }]],
  tilts: [{ x: 1, z: 0 }],
};
const pawns = createFryingPanPawns(3).map((pawn) => ({ ...pawn, x: 0, z: 0 }));
const [wave] = waves;
if (!wave) throw new Error("There are no waves");
const moment: Moment = {
  phase: "PLAYING",
  startsIn: 0,
  step: wave.from + 5,
  seenStep: wave.from + 2,
  pawns,
  winners: [],
};
const open = (own = 0) => {
  const game = fryingPan.start(details, 3);
  game.join?.(own);
  return game;
};
const burn = (blisters: number, burntAt: number, y = 0): Moment => ({
  ...moment,
  step: burntAt + 1,
  pawns: pawns.map((pawn, at) =>
    at === 1 ? { ...pawn, blisters, burntAt, y } : pawn,
  ),
});

describe("what the page says", () => {
  test("tells how well done everybody is", () => {
    const texts = range(4).map((blisters) =>
      open().describePawn(1, burn(blisters, 100)),
    );
    expect(texts).toEqual(["roh", "angebraten", "fast durch", "durch"]);
  });

  test("tells how much time is left", () => {
    const read = (step: number) => open().readMeter({ ...moment, step });
    expect(read(wave.glowsAt - 45)).toEqual({
      value: "1,5",
      caption: "bis es glüht",
    });
    expect(read(wave.glowsAt).value).toBe("Autsch!");
    expect(read(wave.coolsAt).caption).toBe("kühlt ab");
  });

  test("shows the way to the closest cool spot, until somebody is there", () => {
    const { findTarget } = open();
    expect(findTarget?.(0, moment)).toEqual([2, 0, 1]);
    const there = pawns.map((pawn) => ({ ...pawn, x: 2.3, z: 1 }));
    expect(findTarget?.(0, { ...moment, pawns: there })).toBeUndefined();
  });

  test("tells about every burn, and warns nobody but the own player", () => {
    const game = open(2);
    const find = (now: Moment) => game.findHappenings?.(now, moment);
    expect(find(moment)).toEqual([]);
    expect(find(burn(1, wave.glowsAt))).toEqual([
      { kind: "HIT", position: 1, text: "Autsch!" },
    ]);
    const late = { ...moment, step: wave.glowsAt - 10 };
    const warning = { kind: "WARN", position: 2, text: "Runter da!" };
    expect(find(late)).toEqual([warning]);
    expect(find({ ...late, step: late.step + 1 })).toEqual([]);
  });

  test("counts whom somebody has outlived", () => {
    const game = open();
    const now = burn(3, 300, -1);
    expect(game.readScore?.(0, now)).toMatchObject({ value: 1, goal: 2 });
    expect(game.readScore?.(1, now)).toMatchObject({ value: 0 });
  });
});

describe.each([3, 4, 6])("the demo with %i figures", (figureCount) => {
  test.each(range(figureCount))("shows it to %i", (own) => {
    const demo = fryingPan.demo?.start(figureCount, own);
    if (!demo) throw new Error("There is no demo");
    let { pawns } = demo.rules;
    const burns: number[] = [];
    for (let step = 1; step <= demo.length; step++) {
      const before = pawns[own]?.blisters;
      pawns = demo.rules.step(pawns, demo.steer(pawns, step), step);
      if (pawns[own]?.blisters !== before) burns.push(step);
    }
    // Safe, burnt, safe again, and then somebody else is done.
    expect(burns).toEqual([waves[1]?.glowsAt]);
    expect(pawns.some(hasFallen)).toBe(true);
    for (const { text } of demo.captions) {
      expect(text.length).toBeLessThanOrEqual(45);
    }
  });
});

test("the picture is as hot as the rules say", () => {
  for (let step = 0; step < 400; step++) {
    // Only full heat hurts, and everybody has to see the difference.
    if (isGlowing(step)) expect(findHeat(step)).toBe(1);
    else expect(findHeat(step)).toBeLessThan(0.92);
  }
  expect(findHeat(wave.from)).toBe(0);
});
