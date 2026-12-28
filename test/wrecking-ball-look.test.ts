import { Vector3 } from "three";
import { describe, expect, test } from "vitest";
import type { Moment } from "../src/client/minigames/moment.ts";
import { leanAside } from "../src/client/minigames/wrecking-ball/dodge.ts";
import { findPacketHeight } from "../src/client/minigames/wrecking-ball/flat-picture.ts";
import { wreckingBall } from "../src/client/minigames/wrecking-ball/wrecking-ball.ts";
import { MinigameCamera } from "../src/client/scene/minigame/minigame-camera.ts";
import {
  createGameShot,
  fieldOfView,
  findFlight,
} from "../src/client/scene/wrecking-ball/wrecking-ball-scenery.ts";
import {
  Ball,
  createWreckingBallPawns,
  findPlaceInLane,
  findRoof,
  findSwing,
  laneHalfWidth,
  swings,
  type WreckingBallDetails,
} from "../src/shared/minigames/wrecking-ball.ts";
import { createPawn, stepsPerSecond } from "../src/shared/movement.ts";

const pawns = createWreckingBallPawns(3);
const details: WreckingBallDetails = {
  figureCount: 3,
  turns: [0, 0, 1.8],
  points: [1, 4, 0],
  packets: [],
};
const moment: Moment = {
  phase: "PLAYING",
  startsIn: 0,
  step: 10,
  seenStep: 7,
  pawns,
  winners: [],
};
const names = ["Mia", "Jonas", "Lena"];

describe("what the page says", () => {
  test("tells the points, and who flies", () => {
    const game = wreckingBall.start(details, 3);
    const shown = [
      { ...createPawn(0, 0.5) },
      { ...createPawn(0, 2.3) },
      { ...createPawn(0, 0), y: -3 },
    ];
    const texts = [0, 1, 2].map((at) =>
      game.describePawn(at, { ...moment, pawns: shown }),
    );
    expect(texts).toEqual(["1 Lohntüte", "4 Lohntüten", "fliegt"]);
  });

  test("counts the swings that are left", () => {
    const game = wreckingBall.start(details, 3);
    const read = (step: number) => game.readMeter({ ...moment, step });
    expect(read(0)).toEqual({ value: "16", caption: "Schwünge" });
    const last = swings.at(-1)?.from ?? 0;
    expect(read(last + 1)).toEqual({ value: "1", caption: "Schwung" });
  });

  test("tells who shoved whom", () => {
    const tell = (news: Partial<WreckingBallDetails>, step = 10) =>
      wreckingBall
        .start({ ...details, ...news }, 3)
        .tellNews?.({ ...moment, step }, names);
    const lastHit = { step: 8, position: 2 };
    expect(tell({})).toBe("");
    expect(tell({ lastHit })).toBe("DONG! Lena fliegt.");
    expect(tell({ lastHit: { ...lastHit, by: 0 } })).toBe(
      "DONG! Mia schubst Lena vor die Birne.",
    );
    expect(tell({ lastHit }, 8 + 2 * stepsPerSecond)).toBe("");
  });

  test("shows the way to the closest packet, as long as there is time", () => {
    const packet = { swing: 0, x: 1, z: 0, landsAt: 40, smashedAt: 70 };
    const packets = [{ ...packet, x: -4 }, packet];
    const game = wreckingBall.start({ ...details, packets }, 3);
    const at = (step: number): Moment => ({
      ...moment,
      step,
      pawns: pawns.map((pawn) => ({ ...pawn, x: 0.8, z: 0 })),
    });
    expect(game.findTarget?.(0, at(30))).toEqual([1, 0, 0]);
    expect(game.findTarget?.(0, at(60))).toBeUndefined();
    // And whoever stays there for too long is told so, but only once.
    game.join?.(0);
    const arrival = new Ball(details).findArrival(findSwing(0), {
      x: 0.8,
      z: 0,
    });
    const find = (step: number) => game.findHappenings?.(at(step), moment);
    expect(find(arrival - 40)).toEqual([]);
    expect(find(arrival - 10)).toEqual([
      { kind: "WARN", position: 0, text: "Raus da!" },
    ]);
    expect(find(arrival - 9)).toEqual([]);
  });

  test("shows the packet falling until it lands", () => {
    const packet = { swing: 0, x: 0, z: 0, landsAt: 60, smashedAt: 90 };
    expect(findPacketHeight(packet, 60)).toBe(0);
    expect(findPacketHeight(packet, 70)).toBe(0);
    expect(findPacketHeight(packet, 55)).toBeGreaterThan(0.5);
    // Before that, it is out of the picture.
    expect(findPacketHeight(packet, 30)).toBeGreaterThan(9);
  });
});

test("the ball never runs through somebody who gets out of its way", () => {
  const ball = new Ball(details);
  const lane = ball.findLane(findSwing(0));
  if (!lane) throw new Error("Nobody sees the shadow");
  const { from, to } = findSwing(0);
  for (let step = from + 20; step < to - 20; step++) {
    const place = ball.placeAt(step);
    for (const pace of [-4, 4]) {
      const pawn = { ...createPawn(0, pace > 0 ? 0.8 : -0.8), velocityZ: pace };
      const shown = leanAside(pawn, ball, step);
      const { aside } = findPlaceInLane(shown, lane);
      if (Math.abs(place.x) < 0.5) {
        expect(Math.abs(aside)).toBeCloseTo(laneHalfWidth);
        // On the side where they were going.
        expect(Math.sign(shown.z)).toBe(Math.sign(pace));
      }
      // Far away from the ball, everybody is where they are.
      if (Math.abs(place.x) > 3) expect(shown).toBe(pawn);
    }
  }
});

test.each([2, 4, 6])(
  "the whole roof is in the picture (%i figures)",
  (count) => {
    const { halfWidth, halfDepth } = findRoof(count);
    const camera = new MinigameCamera(fieldOfView);
    camera.show(createGameShot(halfWidth));
    camera.advance(0, Infinity);
    const placeOf = (x: number, y: number, z: number) => {
      const place = { x: 0, y: 0 };
      expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
      return place;
    };
    for (const side of [-1, 1]) {
      for (const z of [-halfDepth, halfDepth]) {
        const corner = placeOf(side * halfWidth, 0, z);
        expect(corner.x).toBeGreaterThan(0.015);
        expect(corner.x).toBeLessThan(0.985);
        // The cards of the players begin there.
        expect(corner.y).toBeLessThan(0.86);
      }
      const head = placeOf(side * halfWidth, 2.4, -halfDepth);
      expect(head.y).toBeGreaterThan(0.13);
    }
    const size = placeOf(0, 0, 0).y - placeOf(0, 1.8, 0).y;
    expect(size).toBeGreaterThan(count > 4 ? 0.155 : 0.18);
  },
);

test("whoever is hit flies over an edge, and never through the roof", () => {
  const roof = findRoof(6);
  for (const side of [-1, 1]) {
    for (const x of [-6, -3, 0, 3, 6]) {
      const way = findFlight({ x, z: 0 }, side, roof);
      expect(Math.sign(way.x)).toBe(side);
      // Where they are when they come down to the height of the roof.
      const [endX, endZ] = [x + way.x * 0.8, way.z * 0.8];
      const isBesides = Math.abs(endX) > roof.halfWidth + 0.5;
      expect(isBesides || endZ > roof.halfDepth + 0.5).toBe(true);
      expect(Math.abs(way.x)).toBeLessThan(13.1);
    }
  }
});
