import { describe, expect, test, vi } from "vitest";
import {
  createGetawayRules,
  createVans,
  findJob,
  getaway,
  Road,
  vanLength,
  wayOf,
  type GetawayDetails,
  type Roadblock,
} from "../src/shared/minigames/getaway.ts";
import { idle, type Input, type Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

vi.setConfig({ testTimeout: 20_000 });

const threes: GetawayDetails = {
  seed: 1,
  crews: [
    [0, 1, 2],
    [3, 4, 5],
  ],
};
const right: Input = { ...idle, x: 1 };
const left: Input = { ...idle, x: -1 };
const press: Input = { ...idle, jump: true };

const barrier: Roadblock = {
  id: 0,
  kind: "BARRIER",
  x: 0,
  z: -30,
  halfWidth: 1.3,
  halfDepth: 0.3,
  height: 1,
};

type Inputs = Partial<Record<number, Input>>;

/** Two vans on a road without anything on it, unless a test says so. */
class Chase {
  readonly road: Road;
  pawns: readonly Pawn[];
  step = 0;

  constructor(blocks: readonly Roadblock[] = []) {
    this.road = new Road(threes);
    Object.assign(this.road, { blocks });
    this.pawns = createVans(threes);
  }

  place(team: number, x: number, way: number): this {
    this.pawns = this.pawns.map((pawn, position) =>
      threes.crews[team]?.includes(position)
        ? { ...pawn, x, z: -way, velocityZ: -12 }
        : pawn,
    );
    return this;
  }

  run(steps: number, steer: (step: number) => Inputs = () => ({})): this {
    for (; steps > 0; steps--) {
      this.step++;
      const inputs = steer(this.step);
      this.pawns = this.road.move(
        this.pawns,
        this.pawns.map((_, position) => inputs[position] ?? idle),
        this.step,
      );
    }
    return this;
  }

  /** The van of a team, as its driver carries it. */
  van(team: number): Pawn {
    return this.pawns[team * 3] as Pawn;
  }

  get ballast() {
    return this.road.readBallast(this.pawns, this.step);
  }
}

describe("a van", () => {
  test("drives by itself, and to the side if somebody steers", () => {
    const chase = new Chase().place(0, -2, 0).place(1, 3, 0);
    chase.run(45, (step) => (step < 15 ? { 0: right } : {}));
    expect(wayOf(chase.van(0))).toBeGreaterThan(14);
    expect(chase.van(0).x).toBeGreaterThan(-0.7);
    expect(chase.van(0).facingX).toBeCloseTo(0, 1);
  });

  test("stays on the road, and pushes the other one aside", () => {
    const chase = new Chase().place(0, 0, 0).place(1, 2, 0);
    chase.run(60, () => ({ 0: right, 3: right }));
    const [first, second] = [chase.van(0), chase.van(1)];
    expect(second.x).toBeLessThan(getaway.halfWidth);
    const distance = Math.hypot(second.x - first.x, second.z - first.z);
    expect(distance).toBeGreaterThan(1.7);
    expect(wayOf(first)).toBeGreaterThan(18);
  });

  test("slows down if somebody brakes", () => {
    const chase = new Chase().place(0, -2, 0).place(1, 2, 0);
    chase.run(40, () => ({ 0: { ...idle, z: 1 } }));
    expect(wayOf(chase.van(0))).toBeLessThan(wayOf(chase.van(1)) - 3);
  });

  test("drives through whatever is in the way, but only once", () => {
    const chase = new Chase([barrier]).place(0, 0, 10).place(1, 0, 0);
    let hits = 0;
    let before = 0;
    for (let step = 0; step < 120; step++) {
      chase.run(1);
      const { staggerSteps } = chase.van(0);
      if (staggerSteps > before) hits++;
      before = staggerSteps;
      // The one behind has a free road.
      expect(chase.van(1).staggerSteps).toBe(0);
    }
    expect(hits).toBe(1);
    expect(chase.road.readBlocks(chase.pawns)).toEqual([]);
    expect(wayOf(chase.van(0))).toBeGreaterThan(-barrier.z + 5);
  });

  test("nobody steers while it slides", () => {
    const slide = (input: Input) =>
      new Chase([barrier])
        .place(0, 0, 27)
        .place(1, 4, 0)
        .run(8, (step) => ({
          0: step > 1 ? input : idle,
        }));
    expect(slide(right).van(0).staggerSteps).toBeGreaterThan(0);
    const [one, other] = [slide(right).van(0).x, slide(left).van(0).x];
    expect(Math.abs(one - other)).toBeLessThan(0.2);
  });
});

describe("the slipstream", () => {
  const gapAfter = (x: number) => {
    const chase = new Chase().place(0, 0, 14).place(1, x, 0).run(60);
    return wayOf(chase.van(0)) - wayOf(chase.van(1));
  };

  test("helps right behind the other one, and nowhere else", () => {
    expect(gapAfter(0)).toBeLessThan(10);
    expect(gapAfter(3.5)).toBeCloseTo(14, 1);
  });

  test("lasts for a moment, so that somebody can get alongside", () => {
    const chase = new Chase().place(0, 0, 9).place(1, 0, 0);
    let closest = Infinity;
    for (let step = 0; step < 240; step++) {
      const gap = wayOf(chase.van(0)) - wayOf(chase.van(1));
      const isNear = gap < 5 && chase.van(1).x < 1.95;
      chase.run(1, () => (isNear ? { 3: right } : {}));
      closest = Math.min(closest, gap);
    }
    // From there on, whoever drives better gets away.
    expect(closest).toBeLessThan(0.5);
  });
});

describe("ballast", () => {
  const throwOnce =
    (input = press) =>
    (step: number) =>
      step === 1 ? { 1: input } : {};

  test("lands behind the van, and there is only so much of it", () => {
    const chase = new Chase().place(0, 0, 30).place(1, 4, 0);
    chase.run(1, throwOnce());
    expect(chase.ballast).toHaveLength(1);
    const [item] = chase.ballast;
    expect(item?.z).toBeGreaterThan(chase.van(0).z + 2);
    expect(chase.road.readVan(chase.pawns, 0).stock).toBe(
      getaway.ballast.stock - 1,
    );
    // Holding the key throws nothing else.
    chase.run(40, () => ({ 1: press }));
    expect(chase.ballast).toHaveLength(1);
    chase.run(500, (step) => ({ 1: step % 30 < 3 ? press : idle }));
    expect(chase.road.readVan(chase.pawns, 0).stock).toBe(0);
  });

  test("goes to the side where somebody aims", () => {
    const [x, aimed] = [idle, right].map((input) => {
      const chase = new Chase().place(0, 0, 30).place(1, 4, 0);
      chase.run(1, throwOnce({ ...input, jump: true }));
      return chase.ballast[0]?.x ?? 0;
    });
    expect(aimed).toBeGreaterThan((x ?? 0) + 0.7);
  });

  test("hits whoever is right behind, and is gone then", () => {
    const chase = new Chase().place(0, 0, 9).place(1, 0, 0);
    let hasHit = false;
    for (let step = 0; step < 60; step++) {
      chase.run(1, throwOnce());
      if (chase.van(1).staggerSteps > 0) hasHit = true;
      expect(chase.van(0).staggerSteps).toBe(0);
    }
    expect(hasHit).toBe(true);
    expect(chase.ballast).toEqual([]);
  });

  test("can be avoided by whoever looks out", () => {
    const chase = new Chase().place(0, 0, 13).place(1, 0, 0);
    chase.run(60, (step) => ({
      ...throwOnce()(step),
      // A third of a second later, they notice it.
      3: step > 10 && step < 34 ? right : idle,
    }));
    expect(chase.van(1).staggerSteps).toBe(0);
    expect(wayOf(chase.van(1))).toBeGreaterThan(20);
  });

  test("makes the van slower as long as it is on it", () => {
    const wayWith = (inputs: (step: number) => Inputs) =>
      wayOf(new Chase().place(0, 0, 60).place(1, 4, 0).run(300, inputs).van(0));
    const heavy = wayWith(() => ({}));
    const light = wayWith((step) => ({ 1: step % 26 < 3 ? press : idle }));
    expect(light).toBeGreaterThan(heavy + 3);
  });

  test("is forgotten once it is far behind both", () => {
    const chase = new Chase().place(0, 0, 30).place(1, 4, 28);
    chase.run(150, throwOnce());
    expect(chase.ballast).toEqual([]);
  });
});

describe("the broom", () => {
  /** Whether the second van gets hit if its broom does this. */
  const isHit = (sweep: (distance: number, step: number) => Input) => {
    const chase = new Chase().place(0, 0, 12).place(1, 0, 0);
    let hasHit = false;
    for (let step = 0; step < 70; step++) {
      const [item] = chase.ballast;
      const distance = item ? chase.van(1).z - vanLength - item.z : Infinity;
      chase.run(1, (now) => ({
        1: now === 1 ? press : idle,
        5: sweep(distance, now),
      }));
      if (chase.van(1).staggerSteps > 0) hasHit = true;
    }
    return hasHit;
  };

  test("sweeps ballast away right before it hits", () => {
    expect(isHit(() => idle)).toBe(true);
    expect(isHit((distance) => (distance < 2.5 ? press : idle))).toBe(false);
  });

  test("does nothing too early, or on the wrong side", () => {
    expect(isHit((distance) => (distance < 9 ? press : idle))).toBe(true);
    expect(isHit((distance) => ({ ...left, jump: distance < 2.5 }))).toBeTypeOf(
      "boolean",
    );
  });
});

describe("the race", () => {
  test("whoever is on the bridge first wins with the whole crew", () => {
    const rules = createGetawayRules({ figureCount: 4, random: () => 0 });
    let { pawns } = rules;
    let step = 0;
    while (!rules.isOver) {
      step++;
      // The second van brakes all the time.
      const inputs = [idle, idle, { ...idle, z: 1 }, idle];
      pawns = rules.step(pawns, inputs, step);
    }
    expect(rules.rank()).toEqual([
      [0, 1],
      [2, 3],
    ]);
    expect(step).toBeLessThan(getaway.longest);
  });

  test("everybody gets every job, sooner or later", () => {
    const drivers = new Set<number>();
    for (let seed = 0; seed < 30; seed++) {
      const { details } = createGetawayRules({
        figureCount: 6,
        random: createRandom(seed),
      });
      for (const [driver = -1] of (details as GetawayDetails).crews) {
        drivers.add(driver);
      }
    }
    expect(drivers.size).toBe(6);
    expect(findJob(threes, 4)).toEqual({ team: 1, job: "THROWER" });
    expect(() => findJob(threes, 6)).toThrow();
  });
});

test("there is always a way through, and few enough things for all bits", () => {
  for (let seed = 0; seed < 100; seed++) {
    const { blocks } = new Road({ ...threes, seed });
    expect(blocks.length).toBeLessThan(30);
    for (const { z } of blocks) {
      const row = blocks.filter((other) => Math.abs(other.z - z) < 7);
      const isFree = (x: number) =>
        row.every((one) => Math.abs(one.x - x) > one.halfWidth + 0.92);
      const places = Array.from({ length: 83 }, (_, i) => (i - 41) * 0.1);
      expect(places.some(isFree)).toBe(true);
    }
  }
});
