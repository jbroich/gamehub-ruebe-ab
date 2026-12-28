import { Vector3 } from "three";
import { describe, expect, test } from "vitest";
import {
  bottleHunt,
  formatMoney,
} from "../src/client/minigames/bottle-hunt/bottle-hunt.ts";
import { findFlight } from "../src/client/minigames/bottle-hunt/flat-picture.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import {
  createGameShot,
  fieldOfView,
} from "../src/client/scene/bottle-hunt/bottle-hunt-scenery.ts";
import { MinigameCamera } from "../src/client/scene/minigame/minigame-camera.ts";
import {
  bottleHunt as numbers,
  type BottleHuntDetails,
  createBottleHuntPawns,
  findLoad,
  findMachines,
  findYard,
} from "../src/shared/minigames/bottle-hunt.ts";
import type { Pawn } from "../src/shared/movement.ts";

const works = { count: 0, tookAt: 0 };
const details: BottleHuntDetails = {
  figureCount: 3,
  bottles: [
    { id: 1, x: 1, z: 1, step: 0 },
    { id: 2, x: -4, z: 1, step: 0 },
    // Still in the air
    { id: 3, x: 0, z: 0.1, step: 900 },
  ],
  points: [0, 11, 4],
  machines: [works, works],
};
const pawns = createBottleHuntPawns(3).map((pawn, at) => ({
  ...pawn,
  x: 0,
  z: 0,
  ...(at > 0 && { load: 6 }),
}));
const moment: Moment = {
  phase: "PLAYING",
  startsIn: 0,
  step: 100,
  seenStep: 97,
  pawns,
  winners: [],
};
const game = bottleHunt.start(details, 3);

describe("what the page says", () => {
  test("tells how much money everybody has, and what they carry", () => {
    const scores = [0, 1, 2].map((at) => game.readScore?.(at, moment)?.text);
    expect(scores).toEqual(["0,00 €", "2,75 €", "1,00 €"]);
    expect(formatMoney(41)).toBe("10,25 €");
    expect(game.describePawn(0, moment)).toBe("sucht Flaschen");
    expect(game.describePawn(1, moment)).toBe("6 Flaschen");
  });

  test("sends whoever has nothing to a bottle, and a tower to a machine", () => {
    // The third one is closer, but it still flies.
    expect(game.findTarget?.(0, moment)).toEqual([1, 0, 1]);
    const counters = findMachines(3).map(({ counter }) => counter.x);
    const [x = 0] = game.findTarget?.(1, moment) ?? [];
    expect(counters).toContain(x);
  });

  test("tells about every bottle, but not about those a machine takes", () => {
    const change = (load: number, staggerSteps = 0) => ({
      ...moment,
      pawns: pawns.map((pawn, at) =>
        at === 1 ? { ...pawn, load, staggerSteps } : pawn,
      ),
    });
    const find = (now: Moment) => game.findHappenings?.(now, moment);
    expect(find(moment)).toEqual([]);
    expect(find(change(7))).toEqual([{ kind: "TAKE", position: 1 }]);
    expect(find(change(5))).toEqual([]);
    expect(find(change(4, 11))).toEqual([
      { kind: "LOSE", position: 1, text: "-2 Flaschen" },
    ]);
  });
});

describe.each([2, 4, 6])("the demo with %i figures", (figureCount) => {
  test.each([-1, 0, figureCount - 1])("shows it to %i", (own) => {
    const demo = bottleHunt.demo?.start(figureCount, own);
    if (!demo) throw new Error("There is no demo");
    const { rules, star, captions, length } = demo;
    let { pawns } = rules;
    let [highest, lost] = [0, 0];
    for (let step = 1; step <= length; step++) {
      const before = pawns;
      pawns = rules.step(pawns, demo.steer(pawns, step), step);
      const [had, has] = [before, pawns].map((all) =>
        findLoad(all[star] as Pawn),
      ) as [number, number];
      highest = Math.max(highest, has);
      if (has < had && (pawns[star]?.staggerSteps ?? 0) > 0) lost += had - has;
    }
    expect(star).toBe(Math.max(0, own));
    expect(highest).toBeGreaterThanOrEqual(5);
    const { points } = rules.details as BottleHuntDetails;
    expect(points[star]).toBeGreaterThanOrEqual(5);
    // Then somebody shoves, so that nobody has to read what that does.
    expect(lost).toBeGreaterThan(0);
    for (const { text } of captions)
      expect(text.length).toBeLessThanOrEqual(45);
    expect(captions.length).toBeLessThanOrEqual(4);
  });
});

test("a bottle flies until it may be picked up", () => {
  const spilled = { id: 1, x: 1, z: 1, step: 100, from: { x: 0, z: 0 } };
  expect(findFlight(spilled, 100 - numbers.spillSteps)).toBe(0);
  expect(findFlight(spilled, 99)).toBeLessThan(1);
  expect(findFlight(spilled, 100)).toBe(1);
  const { from: _, ...thrown } = spilled;
  // From a balcony it takes longer, so that nobody is surprised.
  expect(findFlight(thrown, 100 - numbers.spillSteps)).toBeGreaterThan(0.3);
});

test.each([2, 4, 6])("the yard is in the picture (%i figures)", (count) => {
  const { halfWidth, halfDepth } = findYard(count);
  const camera = new MinigameCamera(fieldOfView);
  camera.show(createGameShot(count));
  camera.advance(0, Infinity);
  const placeOf = (x: number, y: number, z: number) => {
    const place = { x: 0, y: 0 };
    expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
    return place;
  };
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const feet = placeOf(
        side * (halfWidth - 0.5),
        0,
        end * (halfDepth - 0.5),
      );
      expect(feet.x).toBeGreaterThan(0.015);
      expect(feet.x).toBeLessThan(0.985);
      // The cards of the players begin there.
      expect(feet.y).toBeLessThan(0.86);
    }
  }
  for (const { x, z } of findMachines(count)) {
    // The number that counts along.
    const sign = placeOf(x, 2.9, z);
    expect(sign.y).toBeGreaterThan(0.08);
    expect(sign.x).toBeGreaterThan(0.06);
    expect(sign.x).toBeLessThan(0.94);
  }
  const size = placeOf(0, 0, 0).y - placeOf(0, 1.8, 0).y;
  expect(size).toBeGreaterThan(count > 4 ? 0.135 : 0.16);
});
