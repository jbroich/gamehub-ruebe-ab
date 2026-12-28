import { describe, expect, test, vi } from "vitest";
import { getaway as look } from "../src/client/minigames/getaway/getaway.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import {
  createGetawayRules,
  createVans,
  findJob,
  getaway,
  type GetawayDetails,
  type Plan,
  Road,
} from "../src/shared/minigames/getaway.ts";
import { idle, type Input, type Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

vi.setConfig({ testTimeout: 20_000 });

const pairs: GetawayDetails = {
  seed: 1,
  crews: [
    [0, 1],
    [2, 3],
  ],
};
const right: Input = { ...idle, x: 1 };
const left: Input = { ...idle, x: -1 };
const press: Input = { ...idle, jump: true };

type Inputs = Partial<Record<number, Input>>;
const plan = (changes: Partial<Plan> = {}): Plan => ({
  id: 0,
  kind: "CAR",
  x: -2.4,
  entersAt: 0,
  warnsAt: 500,
  ...changes,
});

/** Two vans on a road without anybody behind them, unless a test says so. */
class Chase {
  readonly road: Road;
  pawns: readonly Pawn[];
  step = 0;

  constructor(plans: readonly Plan[] = []) {
    this.road = new Road(pairs);
    Object.assign(this.road, { plans });
    this.pawns = createVans(pairs);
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

  van(team = 0): Pawn {
    return this.road.vanOf(this.pawns, team) as Pawn;
  }

  scoreOf(team = 0): number {
    return this.road.readScore(this.pawns, team).score;
  }

  get chasers() {
    return this.road.readChasers(this.pawns, this.step);
  }

  get barrels() {
    return this.road.readBarrels(this.pawns, this.step);
  }
}

/** Throws once in this step. */
const throwAt =
  (when: number, position = 1) =>
  (step: number) =>
    step === when ? { [position]: press } : {};

describe("a van", () => {
  test("goes where the keys point, and stays on the road", () => {
    expect(new Chase().run(8, () => ({ 0: right })).van().x).toBeGreaterThan(
      -2,
    );
    const { road, van } = new Chase();
    expect(van).toBeDefined();
    const chase = new Chase().run(60, () => ({ 0: left }));
    expect(chase.van().x).toBeGreaterThan(-road.halfWidth + 0.9);
  });

  test("pushes the other one aside, but never through it", () => {
    const chase = new Chase();
    for (let step = 0; step < 90; step++) {
      chase.run(1, () => ({ 0: right }));
      expect(chase.van(1).x - chase.van(0).x).toBeGreaterThan(1.75);
    }
    expect(chase.van(1).x).toBeGreaterThan(3);
  });

  test("everybody stays on it", () => {
    const chase = new Chase().run(20, () => ({ 0: right }));
    expect(chase.pawns[1]?.x).toBeCloseTo(chase.van().x);
  });

  test("six have a wider road", () => {
    const threes = {
      seed: 1,
      crews: [
        [0, 1, 2],
        [3, 4, 5],
      ],
    };
    expect(new Road(threes).halfWidth).toBeGreaterThan(6);
  });
});

describe("a barrel", () => {
  test("sends a car off the road that is right behind the van", () => {
    const chase = new Chase([plan()]).run(90, throwAt(50));
    expect(chase.scoreOf()).toBe(1);
    expect(chase.chasers).toEqual([]);
    expect(chase.barrels).toEqual([]);
  });

  test("misses whoever drives somewhere else", () => {
    const chase = new Chase([plan({ x: 2.4 })]).run(100, throwAt(50));
    expect(chase.scoreOf()).toBe(0);
    expect(chase.chasers).toHaveLength(1);
  });

  test("hits everything that it touches in the picture", () => {
    const { chaser, barrel } = getaway;
    const touching = chaser.halfWidth.CAR + barrel.radius;
    const isHitFrom = (beside: number) => {
      const chase = new Chase([plan({ x: -2.4 + beside })]);
      // Without weaving, so that the distance is known.
      Object.assign(chase.road, {
        readChasers: () => {
          const z = chaser.follows;
          const place = { ...plan(), x: -2.4 + beside, z };
          return [{ ...place, hits: 0, isWarning: false }];
        },
      });
      return chase.run(40, throwAt(2)).scoreOf() > 0;
    };
    expect(isHitFrom(touching - 0.02)).toBe(true);
    expect(isHitFrom(touching + 0.1)).toBe(true);
    expect(isHitFrom(touching + 0.4)).toBe(false);
  });

  test("after a miss it takes a while, and after a hit it does not", () => {
    const restAfter = (x: number) =>
      new Chase([plan({ x })]).run(75, throwAt(50)).pawns[1]
        ?.shoveCoolDownSteps ?? 0;
    expect(restAfter(2.4)).toBeGreaterThan(35);
    expect(restAfter(-2.4)).toBe(0);
  });

  test("holding the key throws only once", () => {
    const chase = new Chase().run(30, () => ({ 1: press }));
    expect(chase.barrels).toHaveLength(1);
  });

  test("a truck takes three of them, and whoever throws the last gets five", () => {
    const chase = new Chase([plan({ kind: "TRUCK" })]);
    const scores: number[] = [];
    chase.run(130, (step) => {
      scores.push(chase.scoreOf());
      return step > 40 && step % 2 === 0 ? { 1: press } : {};
    });
    expect([...new Set([...scores, chase.scoreOf()])]).toEqual([0, 5]);
    expect(chase.chasers).toEqual([]);
  });

  test("if both hit the same car, the better aim counts", () => {
    const chase = new Chase([plan({ x: -0.6 })]);
    chase.pawns = chase.pawns.map((pawn, position) => ({
      ...pawn,
      x: position < 2 ? -1.95 : 0.1,
    }));
    chase.run(80, (step) => (step === 50 ? { 1: press, 3: press } : {}));
    expect(chase.scoreOf(0) + chase.scoreOf(1)).toBe(1);
  });
});

describe("a car of the customs", () => {
  test("warns everybody before it rams whoever is in front of it", () => {
    const chase = new Chase([plan({ warnsAt: 60 })]);
    let warnedAt = 0;
    let rammedAt = 0;
    while (chase.step < 140) {
      chase.run(1);
      if (!warnedAt && chase.chasers[0]?.isWarning) warnedAt = chase.step;
      if (!rammedAt && chase.van().staggerSteps > 0) rammedAt = chase.step;
    }
    expect(warnedAt).toBe(60);
    expect(rammedAt).toBeGreaterThan(warnedAt + 20);
    expect(chase.van(1).staggerSteps).toBe(0);
  });

  test("does nothing to whoever gets out of its way", () => {
    const chase = new Chase([plan({ warnsAt: 60 })]);
    for (let step = 0; step < 140; step++) {
      chase.run(1, () => (step > 72 && chase.van().x < 0 ? { 0: right } : {}));
      expect(chase.van().staggerSteps).toBe(0);
    }
  });

  test("nobody drives through anybody else, and all of them fit in", () => {
    for (let seed = 0; seed < 60; seed++) {
      for (const crews of [
        pairs.crews,
        [
          [0, 1, 2],
          [3, 4, 5],
        ],
      ]) {
        const road = new Road({ seed, crews });
        const pawns = createVans(road.details);
        expect(road.plans.length).toBeLessThanOrEqual(48);
        for (let step = 0; step < getaway.duration; step += 10) {
          const chasers = road
            .readChasers(pawns, step)
            .filter(({ z }) => z > 0 && z < 16);
          for (const one of chasers) {
            expect(Math.abs(one.x)).toBeLessThan(road.halfWidth);
            for (const other of chasers) {
              if (other.id <= one.id || Math.abs(one.z - other.z) > 3) continue;
              expect(Math.abs(one.x - other.x)).toBeGreaterThan(1.9);
            }
          }
        }
      }
    }
  });
});

test("whoever has more hits wins with the whole crew", () => {
  const rules = createGetawayRules({ figureCount: 4, random: () => 0.3 });
  const { road } = rules;
  let { pawns } = rules;
  const [, [driver = -1, thrower = -1] = []] = road.details.crews;
  for (let step = 1; !rules.isOver; step++) {
    const van = road.vanOf(pawns, 1);
    const [next] = road.readChasers(pawns, step).filter(({ z }) => z > 3);
    const missing = (next?.x ?? 0) - (van?.x ?? 0);
    const inputs = pawns.map((_, position) =>
      position === driver
        ? { ...idle, x: Math.abs(missing) < 0.3 ? 0 : Math.sign(missing) }
        : position === thrower && Math.abs(missing) < 0.8 && step % 2 === 0
          ? press
          : idle,
    );
    pawns = rules.step(pawns, inputs, step);
  }
  expect(rules.rank()[0]).toEqual([2, 3]);
});

describe("what a page says about it", () => {
  const momentOf = (pawns: readonly Pawn[], step: number): Moment => ({
    phase: "PLAYING",
    startsIn: 0,
    step,
    seenStep: step,
    pawns,
    winners: [],
  });

  test("hits and being rammed are told once", () => {
    const round = look.start(pairs, 4);
    const [first] = new Road(pairs).plans;
    if (!first) throw new Error("Somebody has to chase them");
    let pawns: readonly Pawn[] = createVans(pairs);
    const told: (string | undefined)[] = [];
    for (let step = 1; step < 260; step++) {
      const before = momentOf(pawns, step - 1);
      const inputs = pawns.map((_, position) =>
        position === 1 && step === 60 ? press : idle,
      );
      pawns = round.move(pawns, inputs, step);
      const now = momentOf(pawns, step);
      for (const { kind, position } of round.findHappenings?.(now, before) ??
        []) {
        told.push(`${kind} ${position}`);
      }
    }
    expect(told.filter((one) => one === "BRING 1")).toHaveLength(1);
    expect(told.filter((one) => one === "HIT 2")).toHaveLength(1);
    expect(round.readScore?.(0, momentOf(pawns, 260))?.value).toBe(1);
    expect(round.readScore?.(2, momentOf(pawns, 260))?.value).toBe(0);
  });

  test("the driver is sent in front of a car, whoever throws looks at it", () => {
    const round = look.start(pairs, 4);
    const moment = momentOf(createVans(pairs), 40);
    expect(round.findTarget?.(0, moment)?.[2]).toBe(0);
    expect(round.findTarget?.(1, moment)?.[2]).toBeGreaterThan(3);
  });
});

test.each([4, 6])(
  "the example shows a hit, a ram and a truck (%i)",
  (count) => {
    for (let own = 0; own < count; own++) {
      const demo = look.demo?.start(count, own);
      if (!demo) throw new Error("There should be one");
      const { rules, steer, length, star } = demo;
      expect(star).toBe(own);
      const details = rules.details as GetawayDetails;
      const road = new Road(details);
      const { team } = findJob(details, own);
      let { pawns } = rules;
      let scoreBefore = 0;
      let rams = 0;
      for (let step = 1; step <= length; step++) {
        const last = pawns;
        pawns = rules.step(pawns, steer(pawns, step), step);
        const [now = 0, before = 0] = [pawns, last].map(
          (all) => road.vanOf(all, team)?.staggerSteps,
        );
        if (now > before) rams++;
        if (rams === 0) scoreBefore = road.readScore(pawns, team).score;
      }
      expect(scoreBefore).toBeGreaterThan(0);
      expect(rams).toBe(1);
      const { score } = road.readScore(pawns, team);
      expect(score).toBeGreaterThanOrEqual(scoreBefore + 5);
    }
  },
);

test("everybody gets to drive, sooner or later", () => {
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
  expect(findJob(pairs, 3)).toEqual({ team: 1, job: "THROWER", seat: 1 });
  expect(() => findJob(pairs, 6)).toThrow();
});
