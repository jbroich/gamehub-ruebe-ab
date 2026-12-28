import { Vector3 } from "three";
import { describe, expect, test } from "vitest";
import {
  loadingRamp,
  rideAlong,
} from "../src/client/minigames/loading-ramp/loading-ramp.ts";
import { findTruckOffset } from "../src/client/minigames/loading-ramp/truck-ways.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import {
  createGameShot,
  fieldOfView,
  findSlip,
} from "../src/client/scene/loading-ramp/loading-ramp-scenery.ts";
import { MinigameCamera } from "../src/client/scene/minigame/minigame-camera.ts";
import {
  backZ,
  createLoadingRampPawns,
  frontZ,
  loadingRamp as numbers,
  type LoadingRampDetails,
  type Loss,
  Ramp,
} from "../src/shared/minigames/loading-ramp.ts";
import { stepsPerSecond } from "../src/shared/movement.ts";

const pawns = createLoadingRampPawns(3);
const details: LoadingRampDetails = {
  figureCount: 3,
  hauls: [{ kind: "LEAVE", bay: 1, step: 100 }],
  points: [1, 4, 0],
};
const moment: Moment = {
  phase: "PLAYING",
  startsIn: 0,
  step: 100,
  seenStep: 97,
  pawns,
  winners: [],
};
const names = ["Mia", "Jonas", "Lena"];

describe("what the page says", () => {
  test("tells the points, and who leads", () => {
    const game = loadingRamp.start(details, 3);
    const texts = [0, 1, 2].map((at) => game.describePawn(at, moment));
    expect(texts).toEqual(["1 Punkt", "führt mit 4", "0 Punkte"]);
  });

  test("tells how much time is left", () => {
    const game = loadingRamp.start(details, 3);
    const read = (step: number) => game.readMeter({ ...moment, step }).value;
    expect(read(0)).toBe("0:38");
    expect(read(numbers.lastStep - 40)).toBe("0:02");
    expect(read(numbers.lastStep + 50)).toBe("0:00");
  });

  test.each<[Partial<Loss>, string]>([
    [{ by: 0 }, "Mia räumt Lena ab: +1"],
    [{ by: 0, worth: 2 }, "Mia schubst Lena aus dem Rampenlicht: +2!"],
    [{ by: 0, isTaken: true }, "Mia verlädt Lena: +1"],
    [{ isTaken: true }, "Lena fährt mit. Gute Reise!"],
    [{}, "Lena fällt ganz von allein."],
  ])("tells who is to blame", (loss, text) => {
    const lastLoss = { step: 90, position: 2, worth: 1, ...loss };
    const game = loadingRamp.start({ ...details, lastLoss }, 3);
    expect(game.tellNews?.(moment, names)).toBe(text);
    const later = { ...moment, step: 100 + 2 * stepsPerSecond };
    expect(game.tellNews?.(later, names)).toBe("");
  });
});

test("the others are shown on the platform where it is now", () => {
  const ramp = new Ramp(details);
  const [first] = pawns;
  if (!first) throw new Error("Nobody is there");
  const rider = { ...first, x: ramp.findBayX(1), z: 0.5 };
  const moved = rideAlong(rider, ramp, 100, 110);
  expect(moved.z - rider.z).toBeCloseTo(ramp.offsetAt(1, 110) ?? 0);
  const other = { ...first, x: ramp.findBayX(3) };
  expect(rideAlong(other, ramp, 100, 110).z).toBe(other.z);
});

test("a truck is below its platform before that leaves, and stays there", () => {
  const ramp = new Ramp(details);
  const [leave] = details.hauls;
  const arrive = { kind: "ARRIVE", bay: 1, step: 100 } as const;
  if (!leave) throw new Error("There is no truck");
  expect(findTruckOffset(leave, 85)).toBe(0);
  expect(findTruckOffset(leave, 40)).toBeGreaterThan(3);
  expect(findTruckOffset(arrive, 105)).toBe(0);
  expect(findTruckOffset(arrive, 160)).toBeGreaterThan(5);
  ramp.details = { ...details, hauls: [arrive] };
  expect(findTruckOffset(arrive, 80)).toBeCloseTo(ramp.offsetAt(1, 80) ?? 0, 2);
  ramp.details = details;
  expect(findTruckOffset(leave, 120)).toBeCloseTo(
    ramp.offsetAt(1, 120) ?? 0,
    2,
  );
});

test.each([2, 4, 6])(
  "the whole ramp is in the picture (%i figures)",
  (count) => {
    const ramp = new Ramp({ figureCount: count, hauls: [], points: [] });
    const camera = new MinigameCamera(fieldOfView);
    camera.show(createGameShot(ramp));
    camera.advance(0, Infinity);
    const placeOf = (x: number, y: number, z: number) => {
      const place = { x: 0, y: 0 };
      expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
      return place;
    };
    for (const side of [-1, 1]) {
      for (const z of [backZ, frontZ]) {
        const corner = placeOf(side * ramp.halfWidth, 0, z);
        expect(corner.x).toBeGreaterThan(0.015);
        expect(corner.x).toBeLessThan(0.985);
        // The cards of the players begin there.
        expect(corner.y).toBeLessThan(0.86);
      }
      // Below the title and the clock, even for the tallest one.
      const head = placeOf(side * ramp.halfWidth, 2.4, backZ);
      expect(head.y).toBeGreaterThan(0.15);
    }
    const size = placeOf(0, 0, 0).y - placeOf(0, 1.8, 0).y;
    expect(size).toBeGreaterThan(0.17);
  },
);

test("nobody falls through the platform next to them", () => {
  const ramp = new Ramp({ figureCount: 3, hauls: [], points: [] });
  const platforms = ramp.platformsAt(0).filter(({ bay }) => bay !== 2);
  // Off the front edge, and into a hole from both of its sides.
  const front = findSlip({ x: ramp.findBayX(1), z: frontZ + 0.2 }, platforms);
  expect(front.x).toBe(0);
  expect(front.z).toBeGreaterThan(0.3);
  for (const side of [-1, 1]) {
    const x = ramp.findBayX(2) + side * 1;
    const slip = findSlip({ x, z: 0 }, platforms);
    expect(slip.x * side).toBeLessThan(-0.3);
    expect(slip.z).toBe(0);
  }
});
