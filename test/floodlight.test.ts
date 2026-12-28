import { describe, expect, test } from "vitest";
import { floodlight as floodlightLook } from "../src/client/minigames/floodlight/floodlight.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import {
  countGuards,
  createFloodlightPawns,
  createFloodlightRules,
  findYard,
  floodlight,
  guessInput,
  isDazed,
  isLit,
  readBeam,
  readThief,
  type Spot,
} from "../src/shared/minigames/floodlight.ts";
import {
  bodyRadius,
  idle,
  type Input,
  type Pawn,
  stepsPerSecond,
  walkSpeed,
} from "../src/shared/movement.ts";

const range = (count: number) =>
  Array.from({ length: count }, (_, index) => index);

type Steer = (position: number, step: number) => Partial<Input>;
const stay: Steer = () => idle;

function openYard(figureCount = 4) {
  const rules = createFloodlightRules({ figureCount, random: () => 0 });
  const yard = findYard(figureCount);
  let pawns: readonly Pawn[] = rules.pawns;
  let step = 0;
  const night = {
    rules,
    yard,
    details: () => rules.details,
    pawns: () => pawns,
    thief: (position = 1) => readThief(pawns[position] as Pawn),
    beam: () => readBeam(pawns[0] as Pawn),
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
    /** Lets somebody take a crate and bring it home. */
    steal(position: number, pile = yard.piles[0] as Spot) {
      night.put(position, { x: pile.x, z: pile.z + 0.6 });
      night.pass(floodlight.liftSteps);
      night.put(position, { x: -yard.halfWidth + 1, z: yard.safeZ + 0.3 });
      night.pass(1);
    },
  };
  return night;
}

describe.each([4, 6])("with %i figures", (figureCount) => {
  const yard = findYard(figureCount);
  const guards = range(countGuards(figureCount));
  const thieves = range(figureCount).slice(guards.length);

  test("there is always room to walk around, and more ways than lights", () => {
    const { containers, halfWidth, piles } = yard;
    const places = containers.toSorted((one, other) => one.x - other.x);
    const edges = [
      -halfWidth,
      ...places.flatMap((one) => [
        one.x - one.halfWidth,
        one.x + one.halfWidth,
      ]),
      halfWidth,
    ];
    const gaps = range(edges.length / 2).map(
      (gap) => (edges[2 * gap + 1] ?? 0) - (edges[2 * gap] ?? 0),
    );
    for (const gap of gaps) expect(gap).toBeGreaterThan(3 * bodyRadius);
    expect(gaps.length).toBeGreaterThan(guards.length + 1);
    expect(piles.length).toBeGreaterThan(guards.length + 1);
  });

  test("a light that stands still is no wall", () => {
    // The way straight through the middle of a light, at full speed.
    const { radius } = floodlight.light;
    const steps = ((2 * radius) / walkSpeed) * stepsPerSecond;
    // Whoever goes through the middle is caught, whoever cuts it is not.
    expect(steps).toBeGreaterThan(floodlight.catchSteps);
    const chord = 2 * Math.sqrt(radius ** 2 - (radius * 0.72) ** 2);
    expect((chord / walkSpeed) * stepsPerSecond).toBeLessThan(
      floodlight.catchSteps,
    );
    // And no light covers a whole pile or a whole way.
    expect(2 * radius).toBeLessThan(yard.halfWidth);
  });

  test("the thieves win with enough crates", () => {
    const night = openYard(figureCount);
    const thief = figureCount - 1;
    for (const count of range(yard.goals.stolen)) {
      expect(night.rules.isOver).toBe(false);
      night.steal(thief);
      expect(night.details()).toMatchObject({ stolen: count + 1, caught: 0 });
    }
    expect(night.rules.isOver).toBe(true);
    expect(night.rules.rank()).toEqual([thieves, guards]);
  });

  test("the guards win with enough thieves", () => {
    const night = openYard(figureCount);
    const thief = figureCount - 1;
    const { dazedSteps, graceSteps } = floodlight;
    while (!night.rules.isOver) {
      night.put(thief, night.beam());
      night.pass();
      expect(night.details().caught).toBeLessThanOrEqual(yard.goals.caught);
    }
    expect(night.details().stolen).toBe(0);
    if (night.details().caught === yard.goals.caught) {
      expect(night.rules.rank()).toEqual([guards, thieves]);
    }
    expect(dazedSteps + graceSteps).toBeGreaterThan(floodlight.catchSteps);
  });
});

test("when the time is up, whoever is closer to their number wins", () => {
  const night = openYard();
  night.steal(1);
  night.put(1, { x: -5, z: 2.7 });
  while (!night.rules.isOver) night.pass();
  expect(night.rules.rank()[0]).toEqual([1, 2, 3]);
  const idleNight = openYard();
  while (!idleNight.rules.isOver) idleNight.pass();
  expect(idleNight.rules.rank()).toEqual([[0, 1, 2, 3]]);
});

describe("a light", () => {
  test("goes where it is steered, but never onto the street", () => {
    const night = openYard();
    night.pass(120, () => ({ x: -1, z: 1 }));
    const { x, z } = night.beam();
    expect(x).toBe(-night.yard.halfWidth);
    expect(z).toBeCloseTo(night.yard.safeZ - floodlight.light.radius, 3);
    const street = { x, z: night.yard.safeZ + 0.01 };
    expect(isLit(street, [{ x, z }])).toBe(false);
  });

  test("needs some time to turn around", () => {
    const night = openYard();
    night.pass(25, () => ({ x: 1 }));
    const { x } = night.beam();
    night.pass(5, () => ({ x: -1 }));
    expect(night.beam().x).toBeGreaterThan(x);
    night.pass(20, () => ({ x: -1 }));
    expect(night.beam().x).toBeLessThan(x);
  });
});

describe("a thief", () => {
  const pileOf = (night: ReturnType<typeof openYard>) => {
    const [pile] = night.yard.piles;
    return { x: pile?.x ?? 0, z: (pile?.z ?? 0) + 0.7 };
  };

  test("lifts a crate for a moment, and carries one at a time", () => {
    const night = openYard();
    night.put(1, pileOf(night));
    night.pass(floodlight.liftSteps - 1);
    expect(night.thief().hasLoot).toBe(false);
    night.pass(1);
    expect(night.thief()).toMatchObject({ hasLoot: true, liftSteps: 0 });
    night.pass(40);
    night.put(1, { x: -5, z: night.yard.safeZ + 0.3 });
    night.pass(5);
    expect(night.details().stolen).toBe(1);
    expect(night.thief().hasLoot).toBe(false);
  });

  test("is caught once the ring is full, and loses the crate", () => {
    const night = openYard();
    night.put(1, pileOf(night));
    night.pass(floodlight.liftSteps);
    night.put(1, night.beam());
    night.pass(floodlight.catchSteps - 1);
    expect(night.thief()).toMatchObject({ hasLoot: true, caughtSteps: 0 });
    night.pass(1);
    expect(night.thief()).toMatchObject({ hasLoot: false, caughtSteps: 1 });
    expect(isDazed(night.thief())).toBe(true);
    expect(night.details()).toMatchObject({ caught: 1, stolen: 0 });
  });

  test("is as good as new after a moment in the dark", () => {
    const night = openYard();
    night.pass(1);
    for (let round = 0; round < 4; round++) {
      night.put(1, night.beam());
      night.pass(floodlight.catchSteps - 1);
      night.put(1, { x: 5, z: 1.8 });
      night.pass(1);
      expect(night.thief().litSteps).toBe(0);
    }
    expect(night.details().caught).toBe(0);
  });

  test("gets away after that, even out of the middle of a light", () => {
    const night = openYard();
    night.put(1, night.beam());
    const { catchSteps, dazedSteps, graceSteps, light } = floodlight;
    night.pass(catchSteps + dazedSteps + 1);
    const before = night.pawns()[1] as Pawn;
    night.pass(graceSteps - 2, () => ({ x: -1 }));
    const way = before.x - (night.pawns()[1]?.x ?? 0);
    expect(way).toBeGreaterThan(light.radius);
    expect(night.details().caught).toBe(1);
  });
});

test("pages guess that everybody goes on like this", () => {
  const night = openYard();
  night.pass(10, (position) => (position === 0 ? { x: 1 } : { x: -1 }));
  const [guard, thief] = night.pawns() as [Pawn, Pawn];
  expect(guessInput(guard)).toMatchObject({ x: 1, z: 0 });
  expect(guessInput(thief).x).toBeCloseTo(-1, 1);
});

describe("what everybody reads", () => {
  const names = ["Mia", "Jonas", "Lena", "Tom"];
  const details = { figureCount: 4, stolen: 3, caught: 5 };
  const round = floodlightLook.start(details, 4);
  const start = createFloodlightPawns(4);
  /** By position: whether they have loot, are lit, are caught, are lifting. */
  const mark = (
    marks: Readonly<Record<number, readonly number[]>>,
  ): Moment => ({
    phase: "PLAYING",
    startsIn: 0,
    step: 96,
    seenStep: 93,
    winners: [],
    pawns: start.map((pawn, at) => ({
      ...pawn,
      ...(marks[at] && { ride: { gauges: [], marks: marks[at] } }),
    })),
  });

  test("says how everybody is doing", () => {
    const now = mark({ 1: [1, 0, 0, 0], 2: [0, 0, 5, 0], 3: [0, 4, 0, 0] });
    expect(names.map((_, at) => round.describePawn(at, now))).toEqual([
      "leuchtet",
      "hat eine Kiste",
      "erwischt",
      "im Licht!",
    ]);
    const { goals } = findYard(4);
    expect(round.readScore?.(0, now)).toEqual({ value: 5, goal: goals.caught });
    expect(round.readScore?.(2, now)).toEqual({ value: 3, goal: goals.stolen });
  });

  test("answers everything that happens, once", () => {
    const calm = mark({});
    const loaded = mark({ 1: [1, 0, 0, 0], 2: [0, 13, 0, 0], 3: [0, 6, 0, 0] });
    expect(round.findHappenings?.(loaded, calm)).toEqual([
      { kind: "TAKE", position: 1 },
      { kind: "WARN", position: 2 },
    ]);
    const later = mark({ 1: [0, 0, 0, 0], 2: [0, 0, 1, 0], 3: [0, 7, 0, 0] });
    expect(round.findHappenings?.(later, loaded)).toEqual([
      { kind: "BRING", position: 1 },
      { kind: "HIT", position: 2, text: "Erwischt!" },
      { kind: "WARN", position: 3 },
    ]);
    expect(round.findHappenings?.(later, later)).toEqual([]);
  });

  test("points to the crates first, and then to the street", () => {
    const { piles, safeZ } = findYard(4);
    const [, , z = 0] = round.findTarget?.(1, mark({})) ?? [];
    expect(piles.map((pile) => pile.z)).toContain(z);
    const home = round.findTarget?.(1, mark({ 1: [1, 0, 0, 0] }));
    expect(home?.[2]).toBeGreaterThan(safeZ);
    expect(round.findTarget?.(0, mark({}))).toBeUndefined();
  });
});
