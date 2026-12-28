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
  findAlleyHalfWidth,
  findMachines,
} from "../src/shared/minigames/bottle-hunt.ts";

const works = { streak: 0, tookAt: 0, kicksLeft: 0 };
const details: BottleHuntDetails = {
  figureCount: 3,
  bottles: [],
  points: [0, 11, 4],
  machines: [works, works],
};
const moment: Moment = {
  phase: "PLAYING",
  startsIn: 0,
  step: 100,
  seenStep: 97,
  pawns: createBottleHuntPawns(3),
  winners: [],
};

describe("what the page says", () => {
  test("tells how much money everybody has", () => {
    const game = bottleHunt.start(details, 3);
    const texts = [0, 1, 2].map((at) => game.describePawn(at, moment));
    expect(texts).toEqual(["0,00 €", "2,75 €", "1,00 €"]);
    expect(formatMoney(41)).toBe("10,25 €");
  });

  test("tells which machine jams, and when everything counts double", () => {
    const jammed = { ...works, kicksLeft: numbers.kicksNeeded, tookAt: 95 };
    const game = bottleHunt.start({ ...details, machines: [works, jammed] }, 3);
    const tell = (step: number) => game.tellNews?.({ ...moment, step }, []);
    expect(tell(100)).toBe("Der rechte Automat klemmt. Tritt zu!");
    expect(tell(300)).toBe("");
    const final = numbers.lastStep - numbers.finalSteps;
    expect(tell(final + 2)).toBe("Jetzt zählt alles doppelt!");
    expect(game.readMeter({ ...moment, step: final + 2 }).caption).toBe(
      "alles doppelt",
    );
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

test.each([2, 4, 6])("the alley is in the picture (%i figures)", (count) => {
  const halfWidth = findAlleyHalfWidth(count);
  const camera = new MinigameCamera(fieldOfView);
  camera.show(createGameShot(halfWidth));
  camera.advance(0, Infinity);
  const placeOf = (x: number, y: number, z: number) => {
    const place = { x: 0, y: 0 };
    expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
    return place;
  };
  for (const side of [-1, 1]) {
    for (const z of [-1, 1]) {
      const reach = numbers.halfDepth - 0.5;
      const feet = placeOf(side * (halfWidth - 0.5), 0, z * reach);
      expect(feet.x).toBeGreaterThan(0.02);
      expect(feet.x).toBeLessThan(0.98);
      // The cards of the players begin there.
      expect(feet.y).toBeLessThan(0.86);
    }
  }
  for (const { x, z } of findMachines(count)) {
    // The lamp on top tells whether it works.
    const lamp = placeOf(x, 2.9, z);
    expect(lamp.y).toBeGreaterThan(0.05);
    expect(lamp.x).toBeGreaterThan(0.1);
    expect(lamp.x).toBeLessThan(0.9);
  }
  const size = placeOf(0, 0, 0).y - placeOf(0, 1.8, 0).y;
  expect(size).toBeGreaterThan(0.15);
});
