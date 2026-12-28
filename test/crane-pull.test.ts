import { describe, expect, test } from "vitest";
import {
  type Beat,
  createCranePullRules,
  type CranePullDetails,
  cranePull,
  findHeights,
  moveAtCrane,
  teamOf,
} from "../src/shared/minigames/crane-pull.ts";
import { idle, type Input, stepMs } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { badConnection, type Conditions, World } from "./network.ts";

const range = (count: number) =>
  Array.from({ length: count }, (_, index) => index);

type Steer = (position: number, step: number, beat: Beat) => Partial<Input>;
const rest: Steer = () => idle;
/** The first step in which a pull hits this blow, plus some more. */
const pullAt =
  (offsetOf: (position: number) => number | undefined): Steer =>
  (position, step, beat) => {
    const offset = offsetOf(position);
    const isDue = offset !== undefined && Math.round(beat.at) + offset === step;
    return isDue && !beat.isStuck ? { jump: true } : {};
  };

function startShift({ seed = 1, figureCount = 4 } = {}) {
  const rules = createCranePullRules({
    figureCount,
    random: createRandom(seed),
  });
  let pawns = rules.pawns;
  let step = 0;
  const shift = {
    rules,
    now: () => step,
    pawns: () => pawns,
    details: () => rules.details,
    heights: () => findHeights(rules.details.verdicts),
    /** The blow whose window is open, or the next one. */
    beat: () =>
      rules.details.beats.find(
        ({ at }) => at + cranePull.tolerance >= step + 1,
      ) as Beat,
    pass(count = 1, steer: Steer = rest) {
      for (; count > 0; count--) {
        const beat = shift.beat();
        step++;
        const inputs = pawns.map((_, position) => ({
          ...idle,
          ...steer(position, step, beat),
        }));
        pawns = rules.step(pawns, inputs, step);
      }
    },
    /** Until everything about the next blow is decided. */
    passBlow(steer: Steer = rest) {
      const beat = shift.beat();
      shift.pass(Math.ceil(beat.at + cranePull.tolerance) + 1 - step, steer);
      return beat;
    },
  };
  return shift;
}

describe("the hammer", () => {
  test("gets faster, and never says more than what comes next", () => {
    const intervals: number[] = [];
    let stuckCount = 0;
    for (const seed of range(8)) {
      const shift = startShift({ seed });
      let latest: Beat | undefined;
      let wasStuck = false;
      for (let count = 0; !shift.rules.isOver; count++) {
        shift.pass();
        const { beats, ...others } = shift.details();
        expect(Object.keys(others).toSorted()).toEqual([
          "figureCount",
          "verdicts",
        ]);
        // Everything but the last one has begun to rise already.
        for (const { from } of beats) {
          expect(from).toBeLessThanOrEqual(shift.now());
        }
        const next = beats.at(-1);
        if (!next || next.at === latest?.at) continue;
        if (seed === 1) intervals.push(next.at - next.from);
        expect(next.isStuck && wasStuck).toBe(false);
        wasStuck = next.isStuck;
        stuckCount += next.isStuck ? 1 : 0;
        latest = next;
      }
    }
    expect(intervals.length).toBeGreaterThan(40);
    intervals.slice(1).forEach((interval, index) => {
      const before = intervals[index + 1];
      if (before !== undefined) expect(before).toBeLessThanOrEqual(interval);
    });
    expect(intervals.at(-1)).toBeCloseTo(cranePull.fastest, 1);
    expect(stuckCount / 8).toBeGreaterThan(3);
  });
});

describe("a pull", () => {
  test("lifts most if the whole team hits the blow exactly", () => {
    const measure = (offsets: readonly (number | undefined)[]) => {
      const shift = startShift();
      shift.passBlow(pullAt((position) => offsets[position]));
      return shift.heights()[0] - cranePull.start;
    };
    const together = measure([0, 0]);
    expect(together).toBeCloseTo(cranePull.lift, 2);
    const sloppy = measure([3, -3]);
    expect(sloppy).toBeLessThan(together * 0.75);
    expect(sloppy).toBeGreaterThan(0);
    const alone = measure([0, undefined]);
    // One after the other would need twice as many blows as both at once.
    expect(alone).toBeLessThan(together / 3);
    expect(alone).toBeGreaterThan(0);
  });

  test("at the wrong time lets the crate slip and makes them stumble", () => {
    const shift = startShift();
    for (let blow = 0; blow < 3; blow++) shift.passBlow(pullAt(() => 0));
    const [before] = shift.heights();
    // Until everybody has their hands free again.
    shift.pass(cranePull.pullSteps - 4);
    shift.pass(1, (position) => ({ jump: position === 0 }));
    expect(shift.heights()[0]).toBeCloseTo(before - cranePull.slip / 2, 3);
    expect(shift.heights()[1]).toBe(before);
    expect(shift.pawns()[0]?.staggerSteps).toBe(cranePull.stumbleSteps);
    // As long as they stumble, nothing they press makes it any worse.
    const { length } = shift.details().verdicts;
    shift.pass(cranePull.stumbleSteps - 1, (position, step) => ({
      jump: position === 0 && step % 2 === 0,
    }));
    expect(shift.details().verdicts).toHaveLength(length);
  });

  test("must not come when the hammer is stuck", () => {
    const shift = startShift({ seed: 3 });
    while (!shift.beat().isStuck) shift.passBlow(pullAt(() => 0));
    const before = shift.heights();
    const { at } = shift.beat();
    shift.pass(Math.round(at) - shift.now(), (position, step) => ({
      jump: position === 3 && step === Math.round(at),
    }));
    shift.pass(8);
    expect(shift.heights()[0]).toBe(before[0]);
    const { stuckSlip, slip, stuckStumbleSteps } = cranePull;
    expect(shift.heights()[1]).toBeCloseTo(before[1] - stuckSlip / 2, 3);
    expect(stuckSlip).toBeGreaterThan(3 * slip);
    // The next blow is lost as well, even the slowest one after a sign.
    expect(shift.pawns()[3]?.staggerSteps).toBeGreaterThan(
      stuckStumbleSteps - 10,
    );
  });

  test("needs a new press every time", () => {
    const shift = startShift();
    shift.passBlow((_, step, beat) => ({ jump: step >= Math.round(beat.at) }));
    const [first] = shift.heights();
    expect(first).toBeGreaterThan(cranePull.start);
    shift.passBlow(() => ({ jump: true }));
    expect(shift.heights()[0]).toBeLessThan(first);
  });
});

describe("the shift ends", () => {
  test("once a crate is at the top", () => {
    const shift = startShift();
    while (!shift.rules.isOver) {
      shift.passBlow(pullAt((position) => (position < 2 ? 0 : undefined)));
    }
    expect(shift.heights()[0]).toBeGreaterThanOrEqual(cranePull.top);
    expect(shift.now()).toBeLessThan(cranePull.duration);
    expect(shift.rules.rank()).toEqual([
      [0, 1],
      [2, 3],
    ]);
  });

  test("when the time is up, for the higher crate or for nobody", () => {
    const lazy = startShift({ figureCount: 6 });
    lazy.passBlow(pullAt((position) => (position === 4 ? 0 : undefined)));
    const [left, right] = lazy.heights();
    expect(right).toBeGreaterThan(left);
    const asleep = startShift({ figureCount: 6 });
    while (!asleep.rules.isOver) asleep.pass();
    expect(asleep.now()).toBe(cranePull.duration);
    expect(asleep.rules.rank()).toEqual([[0, 1, 2, 3, 4, 5]]);
  });
});

test.each([2, 4, 6])("%i figures stand in two mirrored teams", (count) => {
  const { pawns } = startShift({ figureCount: count }).rules;
  expect(pawns).toHaveLength(count);
  const [left, right] = [0, 1].map((team) =>
    pawns
      .filter((_, position) => teamOf(position, count) === team)
      .map(({ x }) => Math.abs(x)),
  );
  expect(left).toEqual(right?.toReversed());
  // The cards are in this order as well.
  const places = pawns.map(({ x }) => x);
  expect(places).toEqual(places.toSorted((one, other) => one - other));
  expect(left).toHaveLength(count / 2);
  for (const pawn of pawns) {
    const others = pawns.filter((other) => other !== pawn);
    for (const other of others) {
      expect(Math.abs(pawn.x - other.x)).toBeGreaterThan(1.2);
    }
  }
});

test("teams are always equally large", () => {
  const random = createRandom(1);
  expect(() => createCranePullRules({ figureCount: 5, random })).toThrow();
});

describe("with a slow connection", () => {
  const goodConnection: Conditions = {
    delayMs: 8,
    jitterMs: 3,
    slowShare: 0,
    slowMs: 0,
  };

  /** Two people who press this long after they see the hammer hit. */
  function pullOverNetwork(seed: number, lateMs: number) {
    const rules = createCranePullRules({
      figureCount: 2,
      random: createRandom(seed),
    });
    const world = new World({
      starts: rules.pawns.map(({ x, z }) => ({ x, z })),
      arena: { server: rules.step, page: () => moveAtCrane },
      conditions: [goodConnection, badConnection],
      seed,
    });
    const hits = [0, 1].map(() => new Map<number, number>());
    world.onFrame = (player) => {
      const { others = 0 } = world.pages[player]?.mirror.visibleSteps ?? {};
      for (const { at, isStuck } of rules.details.beats) {
        const seen = hits[player];
        // They know when it comes, because they have seen it fall.
        if (isStuck || at - others > 6 || seen?.has(at)) continue;
        seen?.set(at, world.now + (at - others) * stepMs + lateMs);
      }
    };
    world.readInput = (player, now) => {
      const pressedAt = [...(hits[player]?.values() ?? [])].findLast(
        (time) => time <= now && now < time + 90,
      );
      return pressedAt === undefined
        ? idle
        : { ...idle, jump: true, pressedAt };
    };
    const timings: { [position: number]: number[] } = { 0: [], 1: [] };
    let known: CranePullDetails["verdicts"] = [];
    const count = { missed: 0, slipped: 0 };
    while (!rules.isOver && world.now < 20_000) {
      world.run(50);
      const { verdicts } = rules.details;
      for (const verdict of verdicts) {
        if (known.includes(verdict)) continue;
        for (const [position, timing] of Object.entries(verdict.timings)) {
          if (typeof timing === "number") {
            timings[Number(position)]?.push(timing * stepMs);
          } else if (timing === "MISSED") count.missed++;
          else count.slipped++;
        }
      }
      known = verdicts;
    }
    return { timings, ...count };
  }

  test("both are as exact as they were on their own screens", () => {
    for (const seed of range(4)) {
      const { timings, missed, slipped } = pullOverNetwork(seed + 1, 40);
      expect(missed + slipped).toBeLessThan(3);
      for (const position of [0, 1]) {
        const offsets = timings[position] ?? [];
        expect(offsets.length).toBeGreaterThan(12);
        const average =
          offsets.reduce((sum, offset) => sum + offset, 0) / offsets.length;
        expect(Math.abs(average - 40), `player ${position}`).toBeLessThan(25);
      }
    }
  });
});
