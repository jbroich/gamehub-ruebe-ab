import { describe, expect, test, vi } from "vitest";
import { forklift as look } from "../src/client/minigames/forklift/forklift.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import {
  countAll,
  CrateYard,
  createForkliftPawns,
  createForkliftRules,
  findRole,
  forklift,
  type ForkliftDetails,
} from "../src/shared/minigames/forklift.ts";
import { idle, type Input, type Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { placeOn } from "../src/shared/vehicle.ts";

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
type Inputs = Partial<Record<number, Input>>;

class Shift {
  readonly yard: CrateYard;
  pawns: readonly Pawn[];
  step = 0;

  constructor(details = pairs) {
    this.yard = new CrateYard(details);
    this.pawns = createForkliftPawns(details);
  }

  run(steps: number, steer: (step: number) => Inputs = () => ({})): this {
    for (; steps > 0; steps--) {
      this.step++;
      const inputs = steer(this.step);
      this.pawns = this.yard.move(
        this.pawns,
        this.pawns.map((_, position) => inputs[position] ?? idle),
        this.step,
      );
    }
    return this;
  }

  /** Puts somebody somewhere, looking to the right or to the left. */
  place(position: number, x: number, z: number, facingX = 1): this {
    this.pawns = this.pawns.map((pawn, index) =>
      index === position ? { ...pawn, x, z, facingX, facingZ: 0 } : pawn,
    );
    return this;
  }

  get state() {
    return this.yard.readState(this.pawns);
  }

  get counts() {
    return this.yard.countCrates(this.pawns);
  }

  get car(): Pawn {
    return this.pawns[0] as Pawn;
  }

  /** The first forklift has just taken the crate in the middle of the pile. */
  static loaded(): Shift {
    return new Shift().place(0, -1.7, 0).run(2, () => ({ 1: up }));
  }
}

describe("the yard", () => {
  test("six have more room, and more crates", () => {
    const [four, six] = [pairs, threes].map(
      (details) => new CrateYard(details),
    );
    expect(six?.halfWidth).toBeGreaterThan((four?.halfWidth ?? 0) * 1.3);
    expect(countAll(6)).toBeGreaterThan(countAll(4));
  });

  test("every store has room for all crates there are", () => {
    for (const details of [pairs, threes]) {
      const { slots } = new CrateYard(details);
      const count = countAll(details.crews.flat().length);
      for (const store of slots) expect(store.length).toBeGreaterThan(count);
    }
  });

  test("no forklift fits between two crates in a store", () => {
    for (const details of [pairs, threes]) {
      const { slots } = new CrateYard(details);
      const depths = [...new Set(slots[0]?.map(({ z }) => z))].toSorted(
        (one, other) => one - other,
      );
      depths.slice(1).forEach((z, index) => {
        const gap = z - (depths[index] ?? 0) - 2 * forklift.crate.half;
        expect(gap).toBeLessThan(1.2);
        expect(gap).toBeGreaterThan(0.1);
      });
    }
  });

  test("both teams begin with the same", () => {
    for (const details of [pairs, threes]) {
      const shift = new Shift(details);
      expect(shift.counts[0]).toBe(shift.counts[1]);
      expect(shift.state.crates).toHaveLength(
        countAll(details.crews.flat().length),
      );
    }
  });
});

describe("a forklift", () => {
  test("goes where the keys point, and turns there first if it is empty", () => {
    const shift = new Shift().place(0, -4.5, 2, 1).run(35, () => ({ 0: left }));
    expect(shift.car.facingX).toBeLessThan(-0.9);
  });

  test("goes backwards with a crate, so nobody has to turn around", () => {
    const shift = Shift.loaded();
    const { x } = shift.car;
    shift.run(25, () => ({ 0: left }));
    expect(shift.car.x).toBeLessThan(x - 2);
    expect(shift.car.facingX).toBeGreaterThan(0.9);
  });

  test("never drives through a crate or a wall", () => {
    const random = createRandom(3);
    const shift = new Shift(threes);
    let keys: Inputs = {};
    for (let step = 0; step < 900; step++) {
      if (step % 20 === 0) {
        const pick = () => Math.floor(random() * 3) - 1;
        keys = Object.fromEntries(
          [0, 3].map((driver) => [driver, { ...idle, x: pick(), z: pick() }]),
        );
      }
      shift.run(1, () => keys);
      for (const driver of [0, 3]) {
        const car = shift.pawns[driver] as Pawn;
        expect(Math.abs(car.x)).toBeLessThan(shift.yard.halfWidth);
        for (const { x, z } of shift.state.crates) {
          expect(Math.hypot(car.x - x, car.z - z)).toBeGreaterThan(0.85);
        }
      }
    }
  });
});

describe("the fork", () => {
  /** Whether it finds a crate that is this far beside its own middle. */
  const isTakenFrom = (aside: number) => {
    const shift = new Shift().place(0, -1.7, aside).run(2, () => ({ 1: up }));
    return shift.state.forks[0]?.load !== undefined;
  };

  test("takes whatever is roughly in front of it", () => {
    expect(isTakenFrom(0)).toBe(true);
    expect(isTakenFrom(0.75)).toBe(true);
    expect(isTakenFrom(-0.75)).toBe(true);
    const tooFar = new Shift().place(0, -3.2, 0).run(2, () => ({ 1: up }));
    expect(tooFar.state.forks[0]?.load).toBeUndefined();
  });

  test("lifts the crate by itself, one press is enough", () => {
    const shift = Shift.loaded().run(20);
    expect(shift.state.forks[0]?.height).toBeCloseTo(forklift.fork.top);
  });

  test("goes up and down without anything on it, so it can be seen", () => {
    const shift = new Shift().run(8, () => ({ 1: up }));
    expect(shift.state.forks[0]?.height).toBeGreaterThan(0.2);
    expect(shift.run(10).state.forks[0]?.height).toBe(0);
  });

  test("unloads onto a free place, wherever in the own store", () => {
    for (const x of [-4.2, -5]) {
      const shift = Shift.loaded().run(15).place(0, x, 1);
      const before = shift.counts[0] ?? 0;
      shift.run(20, (step) => (step === shift.step ? { 1: down } : {}));
      expect(shift.counts[0]).toBe(before + 1);
      const slots = shift.yard.slots[0] ?? [];
      for (const crate of shift.state.crates) {
        if (shift.yard.findOwner(crate.x) !== 0) continue;
        const isTidy = slots.some(
          ({ x: slotX, z }) => Math.hypot(slotX - crate.x, z - crate.z) < 0.06,
        );
        expect(isTidy).toBe(true);
      }
    }
  });

  test("anywhere else, the crate stays, and the next one takes a while", () => {
    const shift = Shift.loaded().run(15);
    shift.run(14, (step) => (step === shift.step ? { 1: down } : {}));
    expect(shift.state.forks[0]?.load).toBeUndefined();
    expect(shift.counts).toEqual([2, 2]);
    shift.run(5).run(3, () => ({ 1: up }));
    expect(shift.state.forks[0]?.load).toBeUndefined();
    shift.run(30).run(3, () => ({ 1: up }));
    expect(shift.state.forks[0]?.load).toBeDefined();
  });

  test("whatever is still on a fork does not count", () => {
    const shift = Shift.loaded().run(15).place(0, -5, 1).run(1);
    expect(shift.counts).toEqual([2, 2]);
  });
});

describe("somebody on foot", () => {
  const near = () => new Shift(threes).place(2, -4.1, 0);

  test("takes a crate by running into it, and brings it home", () => {
    const shift = near();
    const before = shift.counts[0] ?? 0;
    shift.run(20, () => ({ 2: right }));
    expect(shift.state.hands[0]).toBeDefined();
    shift.run(60, () => ({ 2: left }));
    expect(shift.state.hands[0]).toBeUndefined();
    expect(shift.counts[0]).toBe(before + 1);
  });

  test("is slower with a crate", () => {
    const wayIn = (shift: Shift) => {
      const { x = 0 } = shift.pawns[2] ?? {};
      shift.run(10, () => ({ 2: left }));
      return Math.abs((shift.pawns[2]?.x ?? 0) - x);
    };
    const loaded = near().run(20, () => ({ 2: right }));
    const empty = new Shift(threes)
      .place(2, 0.6, 4.6)
      .run(6, () => ({ 2: left }));
    expect(wayIn(loaded)).toBeLessThan(wayIn(empty) * 0.8);
  });

  test("shoving gets nothing off a fork", () => {
    const shift = new Shift(threes).place(3, 3.3, 0, -1);
    const [crate] = shift.state.crates;
    shift.place(3, (crate?.x ?? 0) + 1.7, crate?.z ?? 0, -1);
    shift.run(3, () => ({ 4: up }));
    expect(shift.state.forks[1]?.load).toBeDefined();
    const { x = 0, z = 0 } = shift.pawns[3] ?? {};
    shift.place(2, x - 1.8, z + 1);
    shift.run(60, (step) => ({ 2: { ...idle, z: -1, shove: step % 2 === 0 } }));
    expect(shift.state.forks[1]?.load).toBeDefined();
  });

  test("drops the crate if a forklift runs them over", () => {
    const shift = near().run(20, () => ({ 2: right }));
    expect(shift.state.hands[0]).toBeDefined();
    // In front of the own store, there is nothing else in the way.
    shift.place(2, -4.2, 1.1).place(3, -7.4, 1.1);
    let wasKnockedOver = false;
    shift.run(40, () => {
      wasKnockedOver ||= (shift.pawns[2]?.staggerSteps ?? 0) > 0;
      return { 3: right };
    });
    expect(wasKnockedOver).toBe(true);
    expect(shift.state.hands[0]).toBeUndefined();
    expect(shift.counts).toEqual([2, 2]);
  });
});

test("whoever is rammed hard loses the crate, and only then", () => {
  const ram = (distance: number) => {
    const shift = Shift.loaded().run(15);
    shift.place(2, shift.car.x + distance, 0.2, -1);
    // Without anything in the way.
    shift.run(45, () => ({ 2: left }));
    return shift.state.forks[0]?.load === undefined;
  };
  expect(ram(5.5)).toBe(true);
  expect(ram(1.9)).toBe(false);
});

describe("the end", () => {
  test("whoever has more wins, and a tie goes on for a while", () => {
    const rules = createForkliftRules({ figureCount: 4, random: () => 0 });
    let { pawns } = rules;
    let step = 0;
    while (!rules.isOver) pawns = rules.step(pawns, [], ++step);
    expect(step).toBe(forklift.duration + forklift.overtime);
    expect(rules.rank()).toEqual([[0, 1, 2, 3]]);

    const other = createForkliftRules({ figureCount: 4, random: () => 0 });
    pawns = other.pawns.map((pawn) => pawn);
    step = 0;
    while (!other.isOver) {
      step++;
      const isLoaded = other.yard.readState(pawns).forks[0]?.load !== undefined;
      const car = pawns[0] as Pawn;
      const fork = placeOn(car, forklift.fork.ahead);
      const isClose = other.yard
        .readState(pawns)
        .crates.some(({ x, z }) => Math.hypot(x - fork.x, z - fork.z) < 0.8);
      const isHome = car.x < -other.yard.zoneX - 0.3;
      const drives = isLoaded ? (isHome ? idle : left) : isClose ? idle : right;
      pawns = other.step(
        pawns,
        [drives, isLoaded ? (isHome ? down : idle) : up],
        step,
      );
    }
    expect(step).toBe(forklift.duration);
    expect(other.rank()[0]).toEqual([0, 1]);
  });
});

describe("what a page says about it", () => {
  const round = look.start(pairs, 4);
  const momentOf = (pawns: readonly Pawn[], step: number): Moment => ({
    phase: "PLAYING",
    startsIn: 0,
    step,
    seenStep: step,
    pawns,
    winners: [],
  });

  test("taking, bringing home and losing are told once", () => {
    const shift = new Shift().place(0, -1.7, 0);
    const told: string[] = [];
    const listen = (steps: number, steer: (step: number) => Inputs) => {
      for (; steps > 0; steps--) {
        const before = momentOf(shift.pawns, shift.step);
        shift.run(1, steer);
        const now = momentOf(shift.pawns, shift.step);
        for (const { kind, position } of round.findHappenings?.(now, before) ??
          []) {
          told.push(`${kind} ${position}`);
        }
      }
    };
    listen(10, () => ({ 1: up }));
    listen(14, () => ({ 1: down }));
    listen(35, () => ({}));
    listen(5, () => ({ 1: up }));
    listen(35, () => ({ 0: left }));
    listen(15, () => ({ 1: down }));
    expect(told).toEqual(["TAKE 1", "LOSE 1", "TAKE 1", "BRING 1"]);
    expect(round.readScore?.(1, momentOf(shift.pawns, 1))?.value).toBe(3);
  });

  test("the way leads to a crate, and with it back home", () => {
    const empty = new Shift();
    const target = round.findTarget?.(0, momentOf(empty.pawns, 1));
    expect(Math.abs(target?.[0] ?? 9)).toBeLessThan(empty.yard.zoneX);
    const loaded = Shift.loaded();
    const home = round.findTarget?.(1, momentOf(loaded.pawns, 1));
    expect(home?.[0]).toBeLessThan(-loaded.yard.zoneX);
  });
});

test.each([4, 6])(
  "the example brings one home and steals one (%i)",
  (count) => {
    for (let own = 0; own < count; own++) {
      const demo = look.demo?.start(count, own);
      if (!demo) throw new Error("There should be one");
      const { rules, steer, length } = demo;
      const details = rules.details as ForkliftDetails;
      const yard = new CrateYard(details);
      const { team } = findRole(details, own);
      let { pawns } = rules;
      let hasStolen = false;
      for (let step = 1; step <= length; step++) {
        const before = yard.countCrates(pawns);
        pawns = rules.step(pawns, steer(pawns, step), step);
        const now = yard.countCrates(pawns);
        hasStolen ||= (now[1 - team] ?? 0) < (before[1 - team] ?? 0);
      }
      expect(hasStolen).toBe(true);
      const counts = yard.countCrates(pawns);
      expect(counts[team]).toBeGreaterThan(counts[1 - team] ?? 0);
    }
  },
);

test("everybody gets to drive, sooner or later", () => {
  const drivers = new Set<number>();
  for (let seed = 0; seed < 30; seed++) {
    const { details } = createForkliftRules({
      figureCount: 6,
      random: createRandom(seed),
    });
    for (const [driver = -1] of (details as ForkliftDetails).crews) {
      drivers.add(driver);
    }
  }
  expect(drivers.size).toBe(6);
  expect(() => findRole(pairs, 6)).toThrow();
});
