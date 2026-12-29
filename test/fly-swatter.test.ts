import { describe, expect, test } from "vitest";
import {
  approachSteps,
  departureSteps,
  findInsect,
  type Insect,
  type InsectKind,
  isSitting,
} from "../src/shared/minigames/cake-guests.ts";
import {
  Cake,
  countPoints,
  createFlySwatterRules,
  createSwatters,
  findStands,
  findStrikeEnd,
  flySwatter,
  type FlySwatterDetails,
  rankSwatters,
  readSwatter,
} from "../src/shared/minigames/fly-swatter.ts";
import { idle, type Input, type Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { range } from "./bots.ts";
import { createWanderers } from "./network.ts";

const { falls, lies, lifts } = flySwatter.strike;
const press = (changes: Partial<Input>): Input => ({ ...idle, ...changes });
const strike = press({ jump: true });

const sit = (kind: InsectKind, x: number, z: number, id = 0): Insect => ({
  // Far away from the numbers of those who come on their own.
  id: 1000 + id,
  kind,
  x,
  z,
  landsAt: 0,
  from: 0,
});

/** A game in which nobody comes but whom the test puts onto the cake. */
function open(insects: readonly Insect[], places: readonly [number, number][]) {
  const rules = createFlySwatterRules({
    figureCount: Math.max(2, places.length),
    random: createRandom(1),
  });
  const { cake } = rules;
  cake.details = { ...cake.details, insects };
  let pawns: Pawn[] = rules.pawns.map((pawn, position) => {
    const [x, z] = places[position] ?? [4, 0];
    return { ...pawn, x, z };
  });
  let step = 0;
  return {
    cake,
    get pawns() {
      return pawns;
    },
    get step() {
      return step;
    },
    /** Everybody keeps doing the same. */
    play(steps: number, inputs: readonly Input[] = []) {
      for (let count = 0; count < steps; count++) {
        step++;
        pawns = rules.step(
          pawns,
          pawns.map((_, position) => inputs[position] ?? idle),
          step,
        );
      }
    },
    read: (position = 0) => readSwatter(pawns[position] as Pawn),
  };
}

describe("a strike", () => {
  test("hits everything below the swatter, and a bluebottle counts three", () => {
    const game = open(
      [
        sit("FLY", 0.4, 0),
        sit("BLUEBOTTLE", -0.5, 0, 1),
        sit("FLY", 1.6, 0, 2),
      ],
      [[0, 0]],
    );
    game.play(falls - 1, [strike]);
    expect(countPoints(game.cake.details, 0)).toBe(0);
    game.play(1);
    expect(game.read().outcome).toBe("HIT");
    expect(countPoints(game.cake.details, 0)).toBe(4);
    expect(countPoints(game.cake.details, 0, game.step - 1)).toBe(0);
    const left = game.cake.details.insects.filter((one) =>
      isSitting(one, game.step),
    );
    expect(left.map(({ id }) => id)).toContain(1002);
    expect(left).toHaveLength(1);
    game.play(lies + lifts);
    expect(game.read().strike).toBe(0);
  });

  test("into nothing but cream leaves a hole, and the swatter is stuck", () => {
    const game = open([], [[1, 1]]);
    game.play(falls, [strike]);
    expect(game.read().outcome).toBe("MISS");
    expect(game.cake.details.holes).toEqual([{ step: falls, x: 1, z: 1 }]);
    game.play(20, [press({ x: 1, jump: true })]);
    expect(game.pawns[0]).toMatchObject({ x: 1, velocityX: 0 });
    game.play(findStrikeEnd("MISS") - falls - 20);
    expect(game.read().strike).toBe(0);
    expect(findStrikeEnd("MISS")).toBeGreaterThan(1.8 * findStrikeEnd("HIT"));
  });

  test("a miss splashes cream into the eyes of whoever is close", () => {
    const game = open(
      [],
      [
        [0, 0],
        [1.4, 0],
        [4, 0],
      ],
    );
    game.play(falls, [strike]);
    expect(range(3).map((one) => game.read(one).cream > 0)).toEqual([
      false,
      true,
      false,
    ]);
    // For a moment, they cannot strike.
    game.play(3, [idle, strike]);
    expect(game.read(1).strike).toBe(0);
  });

  test("on a wasp makes a balloon of the hand, and nothing counts", () => {
    const game = open([sit("WASP", 0.3, 0), sit("FLY", -0.4, 0, 1)], [[0, 0]]);
    game.play(falls, [strike]);
    expect(game.read().outcome).toBe("STUNG");
    expect(game.cake.details.kills).toEqual([]);
    game.play(findStrikeEnd("STUNG") - falls);
    expect(game.read().swollen).toBeGreaterThan(60);
    const x = game.pawns[0]?.x ?? 0;
    game.play(30, [press({ x: 1, jump: true })]);
    expect(game.read().strike).toBe(0);
    const { speed } = flySwatter.hover;
    // It still moves, but slowly.
    expect((game.pawns[0]?.x ?? 0) - x).toBeGreaterThan(1);
    expect((game.pawns[0]?.x ?? 0) - x).toBeLessThan(0.6 * speed);
    game.play(flySwatter.sting.steps);
    game.play(2, [strike]);
    expect(game.read().strike).toBeGreaterThan(0);
  });

  test.each([0, 2])(
    "two that meet block each other, %i steps apart",
    (late) => {
      const game = open(
        [sit("FLY", 0.4, 0)],
        [
          [0, 0],
          [0.8, 0],
        ],
      );
      game.play(late, [strike]);
      game.play(falls, [strike, strike]);
      expect(game.read(0).outcome).toBe("BLOCKED");
      expect(game.read(1).outcome).toBe("BLOCKED");
      expect(game.cake.details.kills).toEqual([]);
    },
  );

  test("whoever comes later bounces off a swatter that lies there", () => {
    const game = open(
      [sit("FLY", 0.4, 0)],
      [
        [0, 0],
        [0.8, 0],
      ],
    );
    game.play(falls, [strike]);
    game.play(1, [idle, strike]);
    expect(game.read(0).outcome).toBe("HIT");
    game.play(falls - 1);
    expect(game.read(1).outcome).not.toBe("HIT");
    expect(countPoints(game.cake.details, 0)).toBe(1);
  });

  test("counts what was on the screen, however slow the connection is", () => {
    const leaving = { ...sit("FLY", 0, 0), leavesAt: falls - 3 };
    const play = (seenStep?: number) => {
      const game = open([leaving], [[0, 0]]);
      const input = press({ jump: true, ...(seenStep && { seenStep }) });
      game.play(falls, [input]);
      return game.read().outcome;
    };
    expect(play()).toBe("MISS");
    expect(play(1)).toBe("HIT");
  });

  test("needs a new press every time", () => {
    const game = open([], [[0, 0]]);
    game.play(200, [strike]);
    expect(game.cake.details.holes).toHaveLength(1);
  });
});

describe("a fly", () => {
  /** How long it stays while a shadow does something. */
  function measureStay(x: number, steer: (step: number) => Input): number {
    const game = open(
      [sit("FLY", 0, 0)],
      [
        [x, 0],
        [4, 0],
      ],
    );
    while (game.step < 300) {
      game.play(1, [steer(game.step)]);
      const [fly] = game.cake.details.insects;
      if (fly?.leavesAt !== undefined) return game.step;
    }
    return Infinity;
  }

  test("leaves a shadow, sooner if that one is in a hurry", () => {
    const still = measureStay(0.4, () => idle);
    const wild = measureStay(0.4, (step) =>
      press({ x: (step + 3) % 14 < 7 ? -1 : 1 }),
    );
    expect(still).toBeGreaterThan(50);
    expect(wild).toBeLessThan(0.8 * still);
    expect(measureStay(3, () => idle)).toBe(Infinity);
  });

  test("can be reached by whoever sneaks up to it", () => {
    const game = open(
      [sit("FLY", 0, 0)],
      [
        [2.6, 0],
        [-4, 0],
      ],
    );
    while ((game.pawns[0]?.x ?? 0) > 0.6) {
      const isClose = (game.pawns[0]?.x ?? 0) < 1.6;
      const isTapping = isClose && game.step % 6 > 2;
      game.play(1, [press({ x: isTapping ? 0 : -1 })]);
    }
    game.play(falls, [strike]);
    expect(game.read().outcome).toBe("HIT");
  });

  test("is scared by a strike next to it", () => {
    const calm = open([sit("FLY", 0, 0)], [[4, 0]]);
    calm.play(60);
    const [fly] = calm.cake.details.insects;
    expect(fly?.leavesAt).toBeUndefined();
    const game = open(
      [sit("FLY", 0, 0)],
      [
        [1.7, 0],
        [-1.7, 0],
      ],
    );
    game.play(falls + 2, [strike, strike]);
    expect(game.cake.details.insects[0]?.leavesAt).toBeDefined();
  });

  test("is to be seen a second before it lands, and flies without a jump", () => {
    for (const kind of ["FLY", "BLUEBOTTLE", "WASP"] as const) {
      const insect = { ...sit(kind, 1, 1), landsAt: 60, leavesAt: 100 };
      expect(findInsect(insect, 60 - approachSteps - 1)).toBeUndefined();
      expect(approachSteps).toBeGreaterThanOrEqual(30);
      let before = findInsect(insect, 60 - approachSteps);
      expect(before?.isFlying).toBe(true);
      for (const step of range(approachSteps + 40 + departureSteps)) {
        const now = findInsect(insect, 61 - approachSteps + step);
        if (!now || !before) break;
        expect(Math.abs(now.x - before.x)).toBeLessThan(0.6);
        expect(Math.abs(now.y - before.y)).toBeLessThan(0.5);
        before = now;
      }
      expect(findInsect(insect, 80)).toMatchObject({ y: 0, isFlying: false });
    }
  });
});

test("swatters never leave the cake", () => {
  const cake = new Cake({ figureCount: 4, insects: [], kills: [], holes: [] });
  let pawns = createSwatters(4);
  const wander = createWanderers(5);
  for (const step of range(600)) {
    const inputs = pawns.map((_, player) => wander(player, step * 33));
    pawns = cake.move(pawns, inputs, step + 1);
    for (const { x, z } of pawns) {
      const edge = (x / cake.halfWidth) ** 2 + (z / cake.halfDepth) ** 2;
      expect(edge).toBeLessThan(1.001);
    }
  }
});

test.each([2, 3, 4, 5, 6])(
  "everybody has a place of their own (%i)",
  (count) => {
    const stands = findStands(count);
    const cake = new Cake({
      figureCount: count,
      insects: [],
      kills: [],
      holes: [],
    });
    stands.forEach(({ x, z }, index) => {
      // Next to the cake and never in front of it.
      const edge = (x / cake.halfWidth) ** 2 + (z / cake.halfDepth) ** 2;
      expect(edge).toBeGreaterThan(1.3);
      expect(z).toBeLessThan(1.2);
      for (const other of stands.slice(index + 1)) {
        expect(Math.hypot(other.x - x, other.z - z)).toBeGreaterThan(1.7);
      }
    });
  },
);

test("the most points win, and equal ones share it", () => {
  const kill = (by: number, kind: InsectKind) => ({
    by,
    kind,
    step: 1,
    x: 0,
    z: 0,
  });
  const details: FlySwatterDetails = {
    figureCount: 4,
    insects: [],
    holes: [],
    kills: [kill(2, "BLUEBOTTLE"), kill(0, "FLY"), kill(3, "FLY")],
  };
  expect(rankSwatters(details)).toEqual([[2], [0, 3], [1]]);
});

test.each([2, 6])("a page calculates the same as the server (%i)", (count) => {
  const rules = createFlySwatterRules({
    figureCount: count,
    random: createRandom(9),
  });
  const page = new Cake(rules.details as FlySwatterDetails);
  const wander = createWanderers(3, { shoveShare: 0.3 });
  let { pawns } = rules;
  while (!rules.isOver) {
    const step: number = (stepOf.get(rules) ?? 0) + 1;
    stepOf.set(rules, step);
    const inputs = pawns.map((_, player) => wander(player, step * 33));
    // What travels is text, and it has to be enough to go on.
    page.details = JSON.parse(
      JSON.stringify(rules.details),
    ) as FlySwatterDetails;
    const known = JSON.parse(JSON.stringify(pawns)) as Pawn[];
    const guessed = page.move(known, inputs, step);
    pawns = rules.step(pawns, inputs, step);
    expect(guessed).toEqual(pawns);
  }
  expect(stepOf.get(rules)).toBe(flySwatter.duration);
  const { insects } = rules.details as FlySwatterDetails;
  // Nobody has to remember whoever left long ago.
  expect(insects.length).toBeLessThan(60);
});

const stepOf = new WeakMap<object, number>();
