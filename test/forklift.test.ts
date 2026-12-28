import { describe, expect, test, vi } from "vitest";
import {
  createForkliftPawns,
  createForkliftRules,
  CrateYard,
  findOwner,
  findRole,
  forklift,
  type ForkliftDetails,
} from "../src/shared/minigames/forklift.ts";
import { idle, type Input, type Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { placeOn, speedsOf } from "../src/shared/vehicle.ts";

vi.setConfig({ testTimeout: 20_000 });

const pairs: ForkliftDetails = {
  crews: [
    [0, 1],
    [2, 3],
  ],
};
const threes: ForkliftDetails = {
  crews: [
    [0, 1, 2],
    [3, 4, 5],
  ],
};
const right: Input = { ...idle, x: 1 };
const left: Input = { ...idle, x: -1 };
const up: Input = { ...idle, z: -1 };
const down: Input = { ...idle, z: 1 };

/** One round that a test steers by hand. */
class Shift {
  readonly yard: CrateYard;
  pawns: readonly Pawn[];

  constructor(details = pairs) {
    this.yard = new CrateYard(details);
    this.pawns = createForkliftPawns(details);
  }

  /** @param inputs What somebody does, by position. All others do nothing. */
  run(steps: number, inputs: Record<number, Input> = {}): this {
    for (let step = 1; step <= steps; step++) {
      this.pawns = this.yard.move(
        this.pawns,
        this.pawns.map((_, position) => inputs[position] ?? idle),
        step,
      );
    }
    return this;
  }

  place(position: number, x: number, z: number, facingX = 1): this {
    this.pawns = this.pawns.map((pawn, index) =>
      index === position
        ? { ...pawn, x, z, facingX, facingZ: 0, velocityX: 0, velocityZ: 0 }
        : pawn,
    );
    return this;
  }

  pawn(position: number): Pawn {
    return this.pawns[position] as Pawn;
  }

  get state() {
    return this.yard.readState(this.pawns);
  }

  /** Drives the left forklift below the crate in the middle and lifts it. */
  takeMiddleCrate(): this {
    this.place(0, -3, 0).run(12, { 1: down }).run(30, { 0: right });
    return this.run(12, { 1: up });
  }
}

const middleCrate = forklift.crateCount - 1;

describe("driving", () => {
  test("goes where the key points, and backwards in reverse", () => {
    const shift = new Shift().place(0, -4, 0).run(15, { 0: right });
    expect(shift.pawn(0).x).toBeGreaterThan(-2.7);
    shift.run(25, { 0: left });
    expect(speedsOf(shift.pawn(0)).ahead).toBeLessThan(-2);
    expect(shift.pawn(0).facingX).toBeCloseTo(1);
    // To the side, it has to turn.
    shift.place(0, -2, 0).run(25, { 0: up });
    expect(shift.pawn(0).facingZ).toBeLessThan(-0.9);
    expect(shift.pawn(0).z).toBeLessThan(-1);
  });

  test("stops at crates, walls and the other forklift", () => {
    const shift = new Shift().place(0, -3, 0).run(60, { 0: right });
    const { x } = shift.pawn(0);
    expect(x).toBeLessThan(-forklift.crate.half - 0.9);
    expect(x).toBeGreaterThan(-1.8);
    shift.place(0, -2, -4).run(60, { 0: up });
    expect(shift.pawn(0).z).toBeGreaterThan(-forklift.halfDepth);
    shift.place(0, -2, 3).place(2, 2, 3, -1);
    shift.run(60, { 0: right, 2: left });
    const gap = shift.pawn(2).x - shift.pawn(0).x;
    expect(gap).toBeGreaterThan(1.9);
  });

  test("only the driver drives, and only the other one lifts", () => {
    const shift = new Shift().place(0, 0, 3);
    const before = shift.pawn(0);
    shift.run(20, { 1: right });
    expect(shift.pawn(0).x).toBe(before.x);
    shift.run(20, { 0: up });
    expect(shift.state.forks[0]?.height).toBeCloseTo(0.3);
    // Whoever works the fork sits on the same forklift.
    const { x, z } = shift.pawn(1);
    const [car] = shift.pawns as [Pawn];
    expect(Math.hypot(x - car.x, z - car.z)).toBeLessThan(1);
  });
});

describe("the fork", () => {
  test("gets below a crate, takes it along and puts it down again", () => {
    const shift = new Shift().takeMiddleCrate();
    expect(shift.state.forks[0]?.load).toBe(middleCrate);
    expect(shift.state.crates).toHaveLength(forklift.crateCount - 1);
    shift.run(60, { 0: left });
    expect(shift.state.forks[0]?.load).toBe(middleCrate);
    shift.run(20, { 1: down });
    expect(shift.state.forks[0]?.load).toBeUndefined();
    const crate = shift.state.crates.find(({ id }) => id === middleCrate);
    expect(crate?.x).toBeLessThan(-3);
    expect(crate?.level).toBe(0);
    // Without lifting it, the forklift only drives away from it.
    shift.run(10, { 0: left });
    expect(shift.state.crates.find(({ id }) => id === middleCrate)).toEqual(
      crate,
    );
  });

  test("does not fit below a crate as long as it is too high", () => {
    const shift = new Shift().place(0, -3.5, 0).run(6, { 1: up });
    shift.run(50, { 0: right });
    expect(placeOn(shift.pawn(0), forklift.fork.ahead).x).toBeLessThan(-0.6);
    shift.run(30, { 1: up });
    expect(shift.state.forks[0]?.load).toBeUndefined();
  });

  test("scrapes over the ground if it is too low", () => {
    const shift = new Shift().takeMiddleCrate();
    const run = (height: number) => {
      const { pawns } = shift;
      const [car] = pawns as [Pawn];
      const ride = { gauges: [height], marks: car.ride?.marks ?? [] };
      shift.pawns = [{ ...car, ride }, ...pawns.slice(1)];
      const before = shift.pawn(0).x;
      shift.run(20, { 0: left });
      const way = before - shift.pawn(0).x;
      shift.pawns = pawns;
      return way;
    };
    expect(run(0.1)).toBeLessThan(run(0.4) * 0.6);
  });

  test("stacks two crates, and only the upper one can be taken", () => {
    const shift = new Shift().takeMiddleCrate();
    // To the crate of the right team that stands closest to the middle.
    const target = shift.state.crates.find(({ x }) => x > 5 && x < 6.5);
    if (!target) throw new Error("There is no such crate");
    shift.run(26, { 1: up });
    shift.place(0, target.x - forklift.fork.ahead - 0.1, target.z);
    shift.run(40, { 1: down });
    const upper = shift.state.crates.find(({ id }) => id === middleCrate);
    expect(upper).toMatchObject({ x: target.x, z: target.z, level: 1 });
    expect(shift.state.forks[0]?.height).toBeCloseTo(forklift.crate.height);
    shift.run(10, { 1: up });
    expect(shift.state.forks[0]?.load).toBe(middleCrate);
  });
});

describe("whoever is hit hard", () => {
  test("loses the crate, and it stays where it falls", () => {
    const shift = new Shift().takeMiddleCrate().run(8, { 0: left });
    const [car] = shift.pawns as [Pawn];
    shift.place(2, car.x + 6, car.z, -1);
    shift.run(60, { 2: left });
    expect(shift.state.forks[0]?.load).toBeUndefined();
    expect(shift.state.crates).toHaveLength(forklift.crateCount);
  });

  test("a slow bump does no harm", () => {
    const shift = new Shift().takeMiddleCrate().run(20, { 0: left });
    const [car] = shift.pawns as [Pawn];
    shift.place(2, car.x + 3.3, car.z, -1).run(5, { 2: left });
    shift.run(30);
    expect(shift.state.forks[0]?.load).toBe(middleCrate);
  });
});

describe("on foot", () => {
  const thief = () => {
    const shift = new Shift(threes);
    shift.place(0, -3, 0).run(12, { 1: down }).run(30, { 0: right });
    return shift.run(12, { 1: up });
  };

  test("somebody shoves the crate off the fork of the others", () => {
    const shift = thief();
    const { x, z } = placeOn(shift.pawn(0), forklift.fork.ahead);
    shift.place(5, x + 1.1, z, -1).run(1, { 5: { ...left, shove: true } });
    expect(shift.state.forks[0]?.load).toBeUndefined();
  });

  test("but not if it hangs too high, or if it is the own one", () => {
    const high = thief().run(30, { 1: up });
    const { x, z } = placeOn(high.pawn(0), forklift.fork.ahead);
    high.place(5, x + 1.1, z, -1).run(1, { 5: { ...left, shove: true } });
    expect(high.state.forks[0]?.load).toBe(middleCrate);
    const own = thief();
    own.place(2, x + 1.1, z, -1).run(1, { 2: { ...left, shove: true } });
    expect(own.state.forks[0]?.load).toBe(middleCrate);
  });

  test("nobody stands their ground against a forklift", () => {
    const shift = new Shift(threes).place(0, -3, 3.4).place(5, 0, 3.4, -1);
    shift.run(25, { 0: right });
    expect(shift.pawn(5).staggerSteps).toBeGreaterThan(0);
    expect(shift.pawn(5).x).toBeGreaterThan(1);
  });
});

describe("the round", () => {
  type Inputs = Partial<Record<number, Input>>;
  const play = (
    steer: (step: number, state: Shift["state"], car: Pawn) => Inputs,
  ) => {
    const rules = createForkliftRules({
      figureCount: 4,
      random: () => 0,
    });
    let { pawns } = rules;
    let step = 0;
    while (!rules.isOver) {
      step++;
      const state = rules.yard.readState(pawns);
      const inputs = steer(step, state, pawns[0] as Pawn);
      pawns = rules.step(
        pawns,
        pawns.map((_, position) => inputs[position] ?? idle),
        step,
      );
    }
    return { rules, pawns, step };
  };

  test("whoever has more crates wins", () => {
    // Only the left team goes for the crate in the middle.
    const { rules, step } = play((_, { forks }, { x, z }) => {
      const hasLoad = forks[0]?.load !== undefined;
      if (hasLoad) return x < -6 ? { 1: down } : { 0: left };
      if (x < -5.9) return {};
      const isThere = x > -1.7;
      return isThere
        ? { 1: up }
        : { 0: { ...right, z: z < -0.15 ? 1 : 0 }, 1: down };
    });
    expect(rules.rank()).toEqual([
      [0, 1],
      [2, 3],
    ]);
    expect(step).toBe(forklift.duration);
  });

  test("nobody wins if both have the same, but only after some more time", () => {
    const { rules, step } = play(() => ({}));
    expect(rules.rank()).toEqual([[0, 1, 2, 3]]);
    expect(step).toBe(forklift.duration + forklift.overtime);
  });

  test("everybody gets every job, sooner or later", () => {
    const drivers = new Set<number>();
    for (let seed = 0; seed < 30; seed++) {
      const rules = createForkliftRules({
        figureCount: 6,
        random: createRandom(seed),
      });
      const details = rules.details as ForkliftDetails;
      expect(details.crews.map((crew) => crew.toSorted())).toEqual(
        threes.crews,
      );
      for (const [driver = -1] of details.crews) drivers.add(driver);
    }
    expect(drivers.size).toBe(6);
    expect(findRole(threes, 4)).toEqual({ team: 1, role: "LIFTER" });
    expect(() => findRole(threes, 6)).toThrow();
  });

  test("both sides begin with the same, mirrored", () => {
    const { crates } = new Shift().state;
    const own = crates.filter(({ x }) => findOwner(x) === 0);
    const other = crates.filter(({ x }) => findOwner(x) === 1);
    expect(own).toHaveLength((forklift.crateCount - 1) / 2);
    const mirrored = other.map(({ x, z, level }) => [-x + 0, -z + 0, level]);
    expect(own.map(({ x, z, level }) => [x, z, level])).toEqual(mirrored);
  });

  test("no crate ever gets lost", () => {
    const shift = new Shift(threes);
    const random = createRandom(5);
    const key = () => Math.floor(random() * 3) - 1;
    for (let round = 0; round < 80; round++) {
      const inputs = Object.fromEntries(
        shift.pawns.map((_, position) => [
          position,
          {
            x: key(),
            z: key(),
            jump: random() < 0.2,
            shove: random() < 0.4,
          } satisfies Input,
        ]),
      );
      shift.run(18, inputs);
      const { crates, forks } = shift.state;
      const loads = forks.flatMap(({ load }) => load ?? []);
      const known = [...crates.map(({ id }) => id), ...loads];
      expect(new Set(known).size).toBe(forklift.crateCount);
      for (const { x, z } of crates) {
        expect(Math.abs(x)).toBeLessThanOrEqual(forklift.halfWidth);
        expect(Math.abs(z)).toBeLessThanOrEqual(forklift.halfDepth);
      }
    }
  });
});
