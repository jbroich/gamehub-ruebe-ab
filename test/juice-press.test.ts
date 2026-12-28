import { describe, expect, test } from "vitest";
import {
  countPlatesLeft,
  juicePress as juicePressLook,
  tellNews,
} from "../src/client/minigames/juice-press/juice-press.ts";
import {
  countHoles,
  countPlates,
  countPresses,
  createJuicePressMove,
  createJuicePressPawns,
  createJuicePressRules,
  drawPlate,
  findGoal,
  findHalfWidth,
  findHoles,
  findPressX,
  findWayToHole,
  juicePress,
  type JuicePressDetails,
  type Plate,
  readPress,
  type Spot,
} from "../src/shared/minigames/juice-press.ts";
import {
  bodyRadius,
  idle,
  type Input,
  type Pawn,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { badConnection, type Conditions, World } from "./network.ts";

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
      while (hall.press(press).phase !== "UP") hall.pass();
      hall.pass(1, (position) => ({ jump: position === press }));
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

  test("holes are inside, apart from each other, and large enough", () => {
    const random = createRandom(5);
    const { reach, halfDepth, holeRadius, safeRadius } = juicePress;
    const halfWidth = findHalfWidth(figureCount);
    for (const count of range(300)) {
      const plate = drawPlate(random, 1 + (count % 3), figureCount);
      expect(plate.length).toBeGreaterThan(0);
      plate.forEach((hole, index) => {
        const { x, z } = hole;
        // Everybody can stand in the middle, wherever the plate is moved to.
        const free = safeRadius - 0.001;
        expect(Math.abs(x) + reach.x).toBeLessThanOrEqual(halfWidth - free);
        expect(Math.abs(z) + reach.z).toBeLessThanOrEqual(halfDepth - free);
        const others = plate.filter((_, at) => at !== index);
        expect(findWayToHole(hole, others)).toBeGreaterThan(2 * holeRadius);
      });
    }
    // Two fit into a hole, if they want to.
    expect(2 * safeRadius).toBeGreaterThan(2 * bodyRadius);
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
    hall.pass(20, (position) => (position === 0 ? { x: 1, z: -1 } : {}));
    const { x, z } = hall.press();
    expect(x).toBeGreaterThan(0.8);
    expect(z).toBeCloseTo(-juicePress.reach.z);
    hall.pass(1, () => ({ x: -1, jump: true }));
    hall.pass(juicePress.fallSteps + juicePress.downSteps - 1, () => ({
      x: -1,
    }));
    expect(hall.press().phase).toBe("DOWN");
    expect(hall.press().x).toBe(x);
    // The next one can be steered while it is still on its way up.
    hall.pass(8, () => ({ x: -1 }));
    expect(hall.press().phase).toBe("RISING");
    expect(hall.press().x).toBeLessThan(x);
  });

  test("needs a new press of the key, and the machine to be ready", () => {
    const hall = openHall();
    hall.pass(300, () => ({ jump: true }));
    expect(hall.press()).toMatchObject({ plate: 1, phase: "UP" });
  });

  test("is only known once it hangs there", () => {
    const hall = openHall();
    expect(hall.details().plates[0]).toHaveLength(1);
    hall.drop();
    expect(hall.details().plates[0]).toHaveLength(1);
    hall.pass(juicePress.downSteps);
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
  test("is safe in a hole and juice everywhere else", () => {
    const hall = openHall();
    const [hole] = hall.holes();
    if (!hole) throw new Error("There has to be a hole");
    hall.put(1, { x: hole.x + juicePress.safeRadius - 0.05, z: hole.z });
    hall.put(2, findDanger(hall.holes()));
    hall.put(3, { x: hole.x - 0.5, z: hole.z });
    hall.drop();
    const { squashedAt, juice, news } = hall.details();
    expect(squashedAt).toEqual([null, null, hall.now(), null]);
    expect(juice).toBe(1);
    expect(news).toEqual([{ step: hall.now(), position: 2 }]);
  });

  test("cannot walk through the plate around a hole", () => {
    const hall = openHall();
    const [hole] = hall.holes();
    if (!hole) throw new Error("There has to be a hole");
    hall.put(1, hole);
    hall.drop();
    hall.pass(juicePress.downSteps - 1, () => ({ x: 1 }));
    const way = findWayToHole(hall.pawns()[1] as Pawn, [hole]);
    expect(way).toBeLessThanOrEqual(juicePress.safeRadius);
    expect(way).toBeGreaterThan(juicePress.safeRadius - 0.1);
    hall.pass(8, () => ({ x: 1 }));
    expect(findWayToHole(hall.pawns()[1] as Pawn, [hole])).toBeGreaterThan(1);
  });

  test("gets up again, and has time to find a hole", () => {
    const hall = openHall();
    hall.put(1, findDanger(hall.holes()));
    hall.drop();
    const { x } = hall.pawns()[1] as Pawn;
    hall.pass(juicePress.flatSteps - 2, () => ({ x: 1 }));
    expect(hall.pawns()[1]?.x).toBeCloseTo(x, 1);
    // The next plate is faster than that, but does not count yet.
    const before = hall.details().juice;
    hall.put(1, findDanger(hall.holes()));
    hall.put(2, hall.holes()[0] as Spot);
    hall.put(3, hall.holes()[1] ?? (hall.holes()[0] as Spot));
    hall.drop();
    const { squashedAt } = hall.details();
    const since = hall.now() - (squashedAt[1] ?? 0);
    expect(since).toBeLessThan(juicePress.flatSteps + juicePress.graceSteps);
    expect(hall.details().juice).toBe(before);
  });
});

describe("what everybody reads", () => {
  const plate: Plate = [{ x: 0, z: 0 }];
  const details: JuicePressDetails = {
    figureCount: 4,
    plates: [[plate]],
    squashedAt: [null, null, 90, 91],
    juice: 4,
    news: [
      { step: 90, position: 2 },
      { step: 91, position: 3 },
    ],
  };
  const names = ["Mia", "Jonas", "Lena", "Tom"];

  test("says who is safe, and how many plates are left", () => {
    const pawns = createJuicePressPawns(4).map((pawn, position) =>
      position === 1 ? { ...pawn, x: 0.3, z: 0 } : pawn,
    );
    const round = juicePressLook.start(details, 4);
    const at = (seenStep: number) =>
      ({
        phase: "PLAYING",
        startsIn: 0,
        step: seenStep + 3,
        seenStep,
        pawns,
        winners: [],
      }) as const;
    const read = (seenStep: number) =>
      names.map((_, position) => round.describePawn(position, at(seenStep)));
    expect(read(95)).toEqual(["zielt", "steht gut", "ist Saft", "ist Saft"]);
    expect(read(200)[2]).toBe("sucht ein Loch");
    expect(round.readMeter(at(95))).toEqual({
      value: "4 von 11",
      caption: `Saft, noch ${countPlates(4)} Platten`,
    });
  });

  test("tells who is liquid now", () => {
    expect(tellNews(details, 89, names)).toBe("");
    expect(tellNews(details, 90, names)).toBe("Lena ist jetzt flüssig.");
    expect(tellNews(details, 95, names)).toBe(
      "Lena und Tom sind jetzt flüssig!",
    );
    expect(tellNews(details, 300, names)).toBe("");
  });
});

test("a slow runner is judged when the plate arrives on their screen", () => {
  const near: Conditions = { ...badConnection, delayMs: 8, jitterMs: 3 };
  const rules = createJuicePressRules({
    figureCount: 4,
    random: createRandom(3),
  });
  const world = new World({
    starts: rules.pawns,
    arena: {
      server: rules.step,
      page: () => createJuicePressMove(4, () => rules.details.plates),
    },
    conditions: [near, badConnection, badConnection, badConnection].map(
      (one) => ({ ...one, slowShare: 0 }),
    ),
    seed: 2,
  });
  const verdicts: { readonly seen: number; readonly isHit: boolean }[] = [];
  let wasDown = false;
  /** How far they were from a hole when they saw it arrive. */
  let seen = 0;
  world.onFrame = (player) => {
    if (player !== 1) return;
    const shown = world.shownBy(1);
    const operator = shown[0];
    const own = shown[1];
    if (!operator || !own) return;
    const isDown = readPress(operator).phase === "DOWN";
    if (isDown && !wasDown) {
      seen = findWayToHole(own, findHoles(shown, rules.details.plates, 0));
    }
    if (!isDown && wasDown) {
      const at = rules.details.squashedAt[1] ?? -Infinity;
      verdicts.push({ seen, isHit: world.room.step - at < 45 });
    }
    wasDown = isDown;
  };
  world.readInput = (player) => {
    const shown = world.shownBy(player);
    const own = shown[player];
    if (!own) return idle;
    if (player === 0) {
      const { phase, phaseSteps, isKeyDown } = readPress(own);
      const isReady = phase === "UP" && phaseSteps > 55;
      return { ...idle, jump: isReady && !isKeyDown };
    }
    const holes = findHoles(shown, rules.details.plates, 0);
    const hole = holes[player % holes.length];
    if (!hole) return idle;
    // The first one sometimes only gets close to a hole, all others stay safe.
    const { plate } = readPress(shown[0] as Pawn);
    const isClumsy = player === 1 && plate % 2 === 1;
    const goal = hole.x + (isClumsy ? 1.5 : 0);
    const press = (way: number) => (Math.abs(way) > 0.12 ? Math.sign(way) : 0);
    return { ...idle, x: press(goal - own.x), z: press(hole.z - own.z) };
  };
  while (!rules.isOver && world.now < 45_000) world.run(33);
  expect(verdicts.length).toBeGreaterThan(8);
  const { safeRadius } = juicePress;
  for (const { seen: way, isHit } of verdicts) {
    // Everybody would call that safe, and everybody would call that a hit.
    if (way < safeRadius - 0.2) expect(isHit).toBe(false);
    if (way > safeRadius + 0.2) expect(isHit).toBe(true);
  }
  expect(verdicts.some(({ isHit }) => isHit)).toBe(true);
  expect(verdicts.some(({ isHit }) => !isHit)).toBe(true);
});
