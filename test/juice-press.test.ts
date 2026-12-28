import { describe, expect, test } from "vitest";
import {
  countPlatesLeft,
  juicePress as juicePressLook,
  tellNews,
} from "../src/client/minigames/juice-press/juice-press.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import {
  countHoles,
  countPresses,
  createJuicePressPawns,
  createJuicePressRules,
  drawPlate,
  findGoal,
  findHoles,
  findPressX,
  findWayToHole,
  juicePress,
  type JuicePressDetails,
  type Plate,
  isLow,
  readFlatSteps,
  readPress,
  type Spot,
} from "../src/shared/minigames/juice-press.ts";
import {
  bodyRadius,
  idle,
  type Input,
  type Pawn,
  stepsPerSecond,
  walkSpeed,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

const range = (count: number) =>
  Array.from({ length: count }, (_, index) => index);

type Steer = (position: number, step: number) => Partial<Input>;
const stay: Steer = () => idle;

function openHall({ figureCount = 4, seed = 1 } = {}) {
  const rules = createJuicePressRules({
    figureCount,
    random: createRandom(seed * 104_729),
  });
  let pawns: readonly Pawn[] = rules.pawns;
  let step = 0;
  const hall = {
    rules,
    now: () => step,
    pawns: () => pawns,
    details: () => rules.details,
    press: (press = 0) => readPress(pawns[press] as Pawn),
    holes: (press = 0) => findHoles(pawns, rules.details.plates, press),
    put(position: number, { x, z }: Spot) {
      pawns = pawns.map((pawn, at) =>
        at === position ? { ...pawn, x, z } : pawn,
      );
    },
    pass(count = 1, steer: Steer = stay) {
      for (; count > 0; count--) {
        step++;
        const inputs = pawns.map((_, position) => ({
          ...idle,
          ...steer(position, step),
        }));
        pawns = rules.step(pawns, inputs, step);
      }
    },
    /** Drops the plate and waits until it is down. */
    drop(press = 0) {
      while (hall.press(press).phase !== "FALLING") {
        hall.pass();
        hall.pass(1, (position) => ({ jump: position === press }));
      }
      while (hall.press(press).phase !== "DOWN") hall.pass();
    },
  };
  return hall;
}

/** Between all holes, or at least far enough from each of them. */
function findDanger(holes: readonly Spot[], x = 0): Spot {
  const places = range(60).map((index) => ({
    x: x - 2.4 + (index % 10) * 0.53,
    z: -1.8 + Math.floor(index / 10) * 0.72,
  }));
  const place = places.find((one) => findWayToHole(one, holes) > 1.3);
  if (!place) throw new Error("There is no danger anywhere");
  return place;
}

describe.each([4, 6])("with %i figures", (figureCount) => {
  const pressCount = countPresses(figureCount);

  test("holes are apart from each other, and a crowd fits into one", () => {
    const random = createRandom(5);
    const { holeRadius, snugRadius } = juicePress;
    for (const count of range(300)) {
      const plate = drawPlate(random, 1 + (count % 3), figureCount);
      expect(plate.length).toBeGreaterThan(0);
      plate.forEach((hole, index) => {
        const others = plate.filter((_, at) => at !== index);
        expect(findWayToHole(hole, others)).toBeGreaterThan(2 * holeRadius);
      });
    }
    // Three stand next to each other in there, shoulder to shoulder.
    expect(snugRadius).toBeGreaterThan((2 * bodyRadius) / Math.sqrt(3));
    expect(snugRadius + bodyRadius).toBeLessThan(holeRadius);
  });

  test("the runners win once all plates are gone", () => {
    const hall = openHall({ figureCount });
    const pass = () =>
      hall.pass(1, (position, step) => ({
        jump: position < pressCount && step % 2 === 0,
      }));
    while (!hall.rules.isOver) {
      for (const runner of range(figureCount).slice(pressCount)) {
        const press = (runner - pressCount) % pressCount;
        const holes = hall.holes(press);
        const hole =
          holes[Math.floor((runner - pressCount) / 2) % holes.length];
        if (hole)
          hall.put(runner, { x: hole.x + (runner % 2) * 0.1, z: hole.z });
      }
      pass();
    }
    expect(countPlatesLeft(hall.pawns(), figureCount)).toBe(0);
    expect(hall.now()).toBeLessThan(juicePress.duration);
    const [winners] = hall.rules.rank();
    expect(winners).toEqual(range(figureCount).slice(pressCount));
  });

  test("the operators win once there is enough juice", () => {
    const hall = openHall({ figureCount });
    while (!hall.rules.isOver) {
      const x = findPressX(0, figureCount);
      const danger = findDanger(hall.holes(), x);
      for (const runner of range(figureCount).slice(pressCount)) {
        hall.put(runner, danger);
      }
      hall.pass(1, (position, step) => ({
        jump: position === 0 && step % 2 === 0,
      }));
    }
    expect(hall.details().juice).toBeGreaterThanOrEqual(findGoal(figureCount));
    expect(hall.rules.rank()[0]).toEqual(range(pressCount));
  });
});

describe("a plate", () => {
  test("can be moved, but not once it falls", () => {
    const hall = openHall();
    hall.pass(40, (position) => (position === 0 ? { x: 1, z: -1 } : {}));
    const { x, z } = hall.press();
    expect(x).toBeCloseTo(juicePress.reach.x);
    expect(z).toBeCloseTo(-juicePress.reach.z);
    hall.pass(1, () => ({ x: -1, jump: true }));
    expect(hall.press().phase).toBe("FALLING");
    const { fallSteps, downSteps, riseSteps } = juicePress;
    // Not even on its way up, because somebody stands in its holes.
    hall.pass(fallSteps + downSteps + riseSteps - 1, () => ({ x: -1 }));
    expect(hall.press().phase).toBe("RISING");
    expect(hall.press().x).toBeCloseTo(x);
    hall.pass(8, () => ({ x: -1 }));
    expect(hall.press().phase).toBe("UP");
    expect(hall.press().x).toBeLessThan(x);
  });

  test("needs a new press of the key, and time to be seen", () => {
    const hall = openHall();
    hall.pass(300, () => ({ jump: true }));
    expect(hall.press()).toMatchObject({ plate: 0, phase: "UP" });
    hall.pass(1);
    hall.pass(1, () => ({ jump: true }));
    expect(hall.press().phase).toBe("FALLING");
  });

  test("is only replaced where nobody can touch it", () => {
    const hall = openHall();
    hall.drop();
    const { phase } = hall.press();
    expect(phase).toBe("DOWN");
    const before = hall.holes();
    while (hall.press().phase !== "UP") {
      expect(hall.details().plates[0]).toHaveLength(1);
      expect(hall.holes()).toEqual(before);
      hall.pass();
    }
    expect(hall.details().plates[0]).toHaveLength(2);
    expect(hall.press().plate).toBe(1);
  });

  test("gets more holes if the operators are ahead, and fewer if not", () => {
    const { most, usual, fewest } = juicePress.holes;
    expect(countHoles(3)).toBe(most);
    expect(countHoles(0)).toBe(usual);
    expect(countHoles(-3)).toBe(fewest);
  });
});

describe("a runner", () => {
  test("lives in the light, and is juice everywhere else", () => {
    const hall = openHall();
    const [hole] = hall.holes();
    if (!hole) throw new Error("There has to be a hole");
    hall.put(1, { x: hole.x + juicePress.lightRadius, z: hole.z });
    hall.put(2, findDanger(hall.holes()));
    hall.put(3, { x: hole.x - 0.5, z: hole.z });
    hall.drop();
    const flat = hall.pawns().map((pawn) => readFlatSteps(pawn) > 0);
    expect(flat).toEqual([false, false, true, false]);
    expect(hall.details().juice).toBe(1);
  });

  test("stays in the hole until the plate is above all heads", () => {
    const hall = openHall();
    const [hole] = hall.holes();
    if (!hole) throw new Error("There has to be a hole");
    hall.put(1, hole);
    hall.drop();
    while (hall.press().phase !== "UP") {
      hall.pass(1, () => ({ x: 1 }));
      const way = findWayToHole(hall.pawns()[1] as Pawn, [hole]);
      if (isLow(hall.press())) {
        expect(way).toBeLessThanOrEqual(juicePress.snugRadius + 0.01);
      }
    }
    expect(findWayToHole(hall.pawns()[1] as Pawn, [hole])).toBeGreaterThan(1);
  });

  test("gets up again in time to reach the next light", () => {
    const hall = openHall();
    hall.put(1, findDanger(hall.holes()));
    hall.drop();
    while (readFlatSteps(hall.pawns()[1] as Pawn) > 0) {
      expect(hall.press().phase).not.toBe("FALLING");
      hall.pass();
    }
    const { readySteps, biteStep } = juicePress;
    const left = readySteps - hall.press().phaseSteps + biteStep;
    // At full speed, that is as far as most lights are.
    expect((left / stepsPerSecond) * walkSpeed).toBeGreaterThan(2.5);
  });
});

describe("what everybody reads", () => {
  const plate: Plate = [{ x: 0, z: 0 }];
  const details: JuicePressDetails = {
    figureCount: 4,
    plates: [[plate]],
    juice: 4,
  };
  const names = ["Mia", "Jonas", "Lena", "Tom"];
  const round = juicePressLook.start(details, 4);
  /** One stands in the light, one does not, and one is flat. */
  const pawns = createJuicePressPawns(4).map((pawn, position) => {
    if (position === 1) return { ...pawn, x: 0.3, z: 0 };
    if (position === 2) return { ...pawn, x: 3, z: 2 };
    const isFlat = position === 3;
    return isFlat ? { ...pawn, ride: { gauges: [], marks: [5] } } : pawn;
  });
  const now: Moment = {
    phase: "PLAYING",
    startsIn: 0,
    step: 90,
    seenStep: 87,
    pawns,
    winners: [],
  };

  test("says who is safe, and how much is missing", () => {
    expect(names.map((_, at) => round.describePawn(at, now))).toEqual([
      "zielt",
      "steht im Licht",
      "steht im Dunkeln",
      "ist Saft",
    ]);
    expect(round.readMeter(now).value).toBe("4 von 14");
    expect(round.readScore?.(0, now)).toEqual({ value: 4, goal: 14 });
    expect(round.readScore?.(2, now)).toEqual({ value: 0, goal: 16 });
    expect(tellNews(pawns, names)).toBe("Tom ist jetzt flüssig.");
  });

  test("sends whoever stands in the dark to the light", () => {
    expect(round.findTarget?.(2, now)).toEqual([0, 0, 0]);
    expect(round.findTarget?.(1, now)).toBeUndefined();
    expect(round.findTarget?.(0, now)).toBeUndefined();
  });

  test("tells every hit and every falling plate once", () => {
    const calm = { ...now, pawns: createJuicePressPawns(4) };
    expect(round.findHappenings?.(now, calm)).toEqual([
      { kind: "HIT", position: 3, text: "Platsch!" },
    ]);
    expect(round.findHappenings?.(now, now)).toEqual([]);
  });
});
