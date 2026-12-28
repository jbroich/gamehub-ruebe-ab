import { Vector3 } from "three";
import { describe, expect, test } from "vitest";
import type { Moment } from "../src/client/minigames/moment.ts";
import { pickleJar } from "../src/client/minigames/pickle-jar/pickle-jar.ts";
import { rideAlong } from "../src/client/minigames/pickle-jar/ride.ts";
import { MinigameCamera } from "../src/client/scene/minigame/minigame-camera.ts";
import { createRoundShot } from "../src/client/scene/minigame/round-shot.ts";
import { fieldOfView } from "../src/client/scene/pickle-jar/pickle-jar-scenery.ts";
import {
  createPickleJarDetails,
  createPickleJarPawns,
  findJarRadius,
  Jar,
  pickleJar as numbers,
} from "../src/shared/minigames/pickle-jar.ts";
import { bodyRadius, type Pawn } from "../src/shared/movement.ts";

const details = createPickleJarDetails(77, 3);
const jar = new Jar(details);
const pawns = createPickleJarPawns(jar);
const moment: Moment = {
  phase: "PLAYING",
  startsIn: 0,
  step: 100,
  seenStep: 97,
  pawns,
  winners: [],
};

describe("what the page says", () => {
  const game = pickleJar.start(details, 3);

  test("tells how sour everybody is", () => {
    const describeAll = (...sourness: number[]) =>
      sourness.map((_, position) =>
        game.describePawn(position, {
          ...moment,
          pawns: pawns.map((pawn, index) => ({
            ...pawn,
            sourness: sourness[index],
            // The last one is just falling in.
            y: index === 2 ? 0 : pawn.y,
          })),
        }),
      );
    expect(describeAll(0, 12.4, 0)).toEqual([
      "noch trocken",
      "12 % sauer",
      "0 % sauer",
    ]);
  });

  test("tells how full the jar is", () => {
    const read = (step: number) => game.readMeter({ ...moment, step }).value;
    expect(read(0)).toBe("0 %");
    expect(read(numbers.lastStep / 2)).toBe("50 %");
    expect(read(numbers.lastStep + 90)).toBe("100 %");
  });

  test("tells when a slice is gone, and when it is almost over", () => {
    const tell = (step: number) => game.tellNews?.({ ...moment, step }, []);
    expect(tell(numbers.firstLossStep - 1)).toBe("");
    expect(tell(numbers.firstLossStep)).toBe("Wieder eine Scheibe weniger.");
    expect(tell(numbers.firstLossStep + 60)).toBe("");
    expect(tell(numbers.lastStep - 30)).toBe("Gleich ist das Glas voll!");
  });
});

describe("what helps to find the way", () => {
  const index = jar.startSlices[0] ?? 0;
  const soakOf = (soak: number) => ({
    ...details,
    loads: details.loads.map((load, at) =>
      at === index ? { ...load, step: 10, soak } : load,
    ),
  });
  const at = (step: number, changes: Partial<Pawn> = {}): Moment => ({
    ...moment,
    step,
    pawns: pawns.map((pawn, position) =>
      position === 0 ? { ...pawn, ...changes } : pawn,
    ),
  });
  const standOn = (soak: number): Moment => {
    const { x, z, height } = new Jar(soakOf(soak)).sliceAt(index, 11);
    return at(11, { x, z, y: height });
  };

  test("warns once before a slice goes down, and shows the next one", () => {
    const dry = pickleJar.start(soakOf(0.2), 3);
    expect(dry.findTarget?.(0, standOn(0.2))).toBeUndefined();
    const game = pickleJar.start(soakOf(0.8), 3);
    game.join?.(0);
    const now = standOn(0.8);
    expect(game.findTarget?.(0, now)).toBeDefined();
    expect(game.findHappenings?.(now, now)).toEqual([
      { kind: "WARN", position: 0, text: "Spring!" },
    ]);
    expect(game.findHappenings?.(now, now)).toEqual([]);
  });

  test("tells who falls in, but not who hops in the vinegar", () => {
    const game = pickleJar.start(details, 3);
    const splash = [{ kind: "HIT", position: 0, text: "Platsch!" }];
    const wet = at(12, { y: 0, isWet: true });
    expect(game.findHappenings?.(wet, at(11, { y: 0.2 }))).toEqual(splash);
    const hop = at(11, { y: 0.2, isWet: true });
    expect(game.findHappenings?.(wet, hop)).toEqual([]);
  });

  test("counts in steps that somebody can read", () => {
    const game = pickleJar.start(details, 3);
    const read = (sourness: number) =>
      game.readScore?.(0, at(9, { sourness }))?.text;
    expect([0, 4.9, 5, 13].map(read)).toEqual(["0 %", "0 %", "5 %", "10 %"]);
  });
});

test("the others are shown on the slice where it is now", () => {
  const [first, second] = pawns;
  if (!first || !second) throw new Error("Nobody is there");
  const from = jar.sliceAt(0, 90);
  const rider = { ...first, x: from.x + 0.4, z: from.z, y: from.height };
  const moved = rideAlong(rider, jar, 90, 96);
  const to = jar.sliceAt(0, 96);
  expect(moved.x - to.x).toBeCloseTo(0.4);
  expect(moved.y).toBe(to.height);
  // Whoever paddles stays where they were.
  const swimmer = { ...second, x: 0, z: 0, y: 0 };
  expect(rideAlong(swimmer, jar, 90, 96)).toBe(swimmer);
});

test.each([2, 4, 6])("everybody is in the picture (%i figures)", (count) => {
  const radius = findJarRadius(count);
  const camera = new MinigameCamera(fieldOfView);
  camera.show(createRoundShot(radius));
  camera.advance(0, Infinity);
  const placeOf = (x: number, y: number, z: number) => {
    const place = { x: 0, y: 0 };
    expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
    return place;
  };
  const reach = radius - bodyRadius;
  for (let corner = 0; corner < 16; corner++) {
    const angle = (corner / 16) * 2 * Math.PI;
    const [x, z] = [Math.sin(angle) * reach, Math.cos(angle) * reach];
    const feet = placeOf(x, 0, z);
    expect(feet.x).toBeGreaterThan(0.02);
    expect(feet.x).toBeLessThan(0.98);
    // The cards of the players begin there.
    expect(feet.y).toBeLessThan(0.86);
    expect(placeOf(x, 2.4, z).y).toBeGreaterThan(0.02);
  }
  const size = placeOf(0, 0, 0).y - placeOf(0, 1.8, 0).y;
  expect(size).toBeGreaterThan(count > 4 ? 0.16 : 0.18);
});
