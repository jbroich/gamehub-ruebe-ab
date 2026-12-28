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
import type { Figure } from "../src/client/scene/figures/figure.ts";
import { Falls } from "../src/client/scene/minigame/falls.ts";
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
  falls: [1, 0, 3],
  fellAt: [40, 0, 90],
};
const moment: Moment = {
  phase: "PLAYING",
  startsIn: 0,
  step: 100,
  seenStep: 97,
  pawns,
  winners: [],
};
const nobody = { falls: [], fellAt: [] };
const names = ["Mia", "Jonas", "Lena"];

describe("what the page says", () => {
  test("tells who has fallen how often, and who has the light", () => {
    const game = loadingRamp.start(details, 3);
    const texts = [0, 1, 2].map((at) => game.describePawn(at, moment));
    expect(texts).toEqual(["1× gefallen", "im Rampenlicht", "3× gefallen"]);
    expect(game.readScore?.(2, moment)).toEqual({
      value: 3,
      text: "3×",
      isLowBest: true,
    });
  });

  test("shows the way off a platform that is about to leave", () => {
    const game = loadingRamp.start(details, 3);
    const ramp = new Ramp(details);
    const stand = (bay: number, step: number): Moment => ({
      ...moment,
      step,
      pawns: pawns.map((pawn) => ({ ...pawn, x: ramp.findBayX(bay) + 0.3 })),
    });
    expect(game.findTarget?.(0, stand(1, 90))).toEqual([
      ramp.findBayX(2),
      0,
      0,
    ]);
    expect(game.findTarget?.(0, stand(2, 90))).toBeUndefined();
    game.join?.(0);
    const find = (now: Moment) => game.findHappenings?.(now, moment) ?? [];
    expect(find(stand(1, 88)).map(({ kind }) => kind)).toEqual(["WARN"]);
    expect(find(stand(1, 89))).toEqual([]);
  });

  test("tells once who has thrown somebody off", () => {
    const lastLoss = { step: 99, position: 2, by: 0 };
    const game = loadingRamp.start({ ...details, lastLoss }, 3);
    const find = () => game.findHappenings?.(moment, moment);
    expect(find()).toEqual([
      { kind: "BRING", position: 0, text: "Und tschüs" },
    ]);
    expect(find()).toEqual([]);
  });

  test("tells how much time is left", () => {
    const game = loadingRamp.start(details, 3);
    const read = (step: number) => game.readMeter({ ...moment, step }).value;
    expect(read(0)).toBe("0:38");
    expect(read(numbers.lastStep - 40)).toBe("0:02");
    expect(read(numbers.lastStep + 50)).toBe("0:00");
  });

  test.each<[Partial<Loss>, string]>([
    [{ by: 0 }, "Mia räumt Lena ab."],
    [{ by: 0, isTaken: true }, "Mia verlädt Lena."],
    [{ isTaken: true }, "Lena fährt mit. Gute Reise!"],
    [{}, "Lena fällt ganz von allein."],
  ])("tells who is to blame", (loss, text) => {
    const lastLoss = { step: 90, position: 2, ...loss };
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
    const ramp = new Ramp({ figureCount: count, hauls: [], ...nobody });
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
      expect(head.y).toBeGreaterThan(0.14);
    }
    const size = placeOf(0, 0, 0).y - placeOf(0, 1.8, 0).y;
    expect(size).toBeGreaterThan(count > 4 ? 0.155 : 0.17);
  },
);

test("nobody falls through the platform next to them", () => {
  const ramp = new Ramp({ figureCount: 3, hauls: [], ...nobody });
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

test("whoever falls stays where they hit the ground", () => {
  const falls = new Falls(-1.45);
  const [pawn] = pawns;
  if (!pawn) throw new Error("Nobody is there");
  const place = { x: 0, y: 0, z: 0 };
  const figure = {
    object: { rotation: { x: 0 }, visible: false },
    position: {
      ...place,
      set: (x: number, y: number, z: number) =>
        Object.assign(place, { x, y, z }),
    },
    perform: () => undefined,
  } as unknown as Figure;
  const shoved = { ...pawn, x: 1, z: 2.7, velocityX: 0, velocityZ: 10 };
  falls.begin(0, shoved);
  const landings: number[] = [];
  let highest = 0;
  for (let step = 0; step < 34; step++) {
    const seconds = step / stepsPerSecond;
    // The pawn slides on and on, because nothing stops it in the air.
    const now = { ...shoved, y: -seconds * 9, z: 2.7 + 10 * seconds };
    const exit = { figure, position: 0, pawn: now, seconds };
    if (falls.show(exit)) landings.push(step);
    if (step === 0) expect(place.y).toBeCloseTo(0);
    highest = Math.max(highest, place.y);
  }
  expect(landings).toHaveLength(1);
  // As fast as whoever jumps down from there.
  expect(falls.seconds).toBeGreaterThan(0.3);
  expect(falls.seconds).toBeLessThan(0.6);
  // Flat on the road, not far from the edge.
  expect(place.y).toBeGreaterThan(-1.45);
  expect(place.y).toBeLessThan(-1);
  expect(place.z).toBeLessThan(2.7 + 3.6);
  expect(figure.object.rotation.x).toBeCloseTo(Math.PI / 2);
});
