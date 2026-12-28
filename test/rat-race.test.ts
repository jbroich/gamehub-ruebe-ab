import { describe, expect, test, vi } from "vitest";
import {
  backyard,
  countLanes,
  findLaneZ,
  type Food,
  type Rubbish,
  type RubbishKind,
} from "../src/shared/minigames/backyard.ts";
import {
  createRatRaceRules,
  createRats,
  guessRider,
  rankRats,
  ratBody,
  ratRace,
  readRat,
  Yard,
} from "../src/shared/minigames/rat-race.ts";
import {
  idle,
  staggerDuration,
  stepsPerSecond,
  type Input,
  type Pawn,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { range } from "./bots.ts";

vi.setConfig({ testTimeout: 20_000 });

const up: Input = { ...idle, z: -1 };
const down: Input = { ...idle, z: 1 };
const jump: Input = { ...idle, jump: true };
const shove: Input = { ...idle, shove: true };

const sizes = {
  BIN: { halfWidth: 0.55, halfDepth: 0.72, height: 1.55 },
  SACK: { halfWidth: 0.4, halfDepth: 0.7, height: 0.5 },
  FENCE: { halfWidth: 0.12, halfDepth: 0.84, height: 0.5 },
} as const;
const middle = 2;

/** Something in one of the five lanes. */
function put(kind: RubbishKind, x: number, lane = middle, id = 0): Rubbish {
  return { id, kind, lane, x, z: findLaneZ(lane, 5), ...sizes[kind] };
}

/** A yard without anything in it, except for what a test needs. */
function createYard(rubbish: Rubbish[] = [], food: Food[] = []): Yard {
  return Object.assign(new Yard(1, 4), { rubbish, food });
}

/** A rat at full speed. */
function placeRat(x: number, lane = middle, changes: Partial<Pawn> = {}): Pawn {
  const [rat] = createRats(1, 1) as [Pawn];
  const { gauges, marks } = rat.ride ?? { gauges: [], marks: [] };
  const ride = { gauges, marks: marks.with(1, lane) };
  const z = findLaneZ(lane, 5);
  return { ...rat, x, z, velocityX: ratRace.speed, ride, ...changes };
}

/** @param inputs What everybody does, or nothing for whoever does nothing. */
function run(
  yard: Yard,
  pawns: readonly Pawn[],
  steps: number,
  inputs: (step: number) => readonly Input[] = () => [],
  watch: (pawns: readonly Pawn[], step: number) => void = () => {},
): readonly Pawn[] {
  for (let step = 1; step <= steps; step++) {
    const wanted = inputs(step);
    pawns = yard.move(
      pawns,
      pawns.map((_, position) => wanted[position] ?? idle),
      step,
    );
    watch(pawns, step);
  }
  return pawns;
}

const tap = (input: Input, steps: number) => (step: number) => [
  step <= steps ? input : idle,
];

describe("a rat", () => {
  test("runs by itself, along its lane", () => {
    const [rat] = run(createYard(), [placeRat(0)], 60) as [Pawn];
    expect(rat.x).toBeCloseTo(2 * ratRace.speed, 1);
    expect(rat.z).toBe(0);
  });

  test.each([
    { name: "a short press", steps: 3, lanes: 1 },
    { name: "a slow finger", steps: 6, lanes: 1 },
    { name: "holding the key", steps: 14, lanes: 2 },
  ])("$name leads $lanes lanes further", ({ steps, lanes }) => {
    const [rat] = run(createYard(), [placeRat(0)], 40, tap(down, steps)) as [
      Pawn,
    ];
    expect(readRat(rat).lane).toBe(middle + lanes);
    expect(rat.z).toBeCloseTo(findLaneZ(middle + lanes, 5), 1);
  });

  test("moves in the very step in which the key goes down, and is there soon", () => {
    const places: number[] = [];
    run(createYard(), [placeRat(0)], 20, tap(up, 3), ([pawn]) =>
      places.push(pawn?.z ?? 0),
    );
    const goal = findLaneZ(middle - 1, 5);
    expect(places[0]).toBeLessThan(-0.08);
    expect(places[7]).toBeLessThan(goal + 0.35);
    // It never runs beyond the lane and back again.
    expect(Math.min(...places)).toBeGreaterThan(goal - 0.02);
    expect(places.at(-1)).toBeCloseTo(goal, 2);
  });

  test("is as fast as before while it changes the lane", () => {
    const straight = run(createYard(), [placeRat(0)], 30)[0]?.x;
    const aside = run(createYard(), [placeRat(0)], 30, tap(up, 20))[0]?.x;
    expect(aside).toBe(straight);
  });

  test("changes the lane in the middle of a jump, too", () => {
    const [rat] = run(createYard(), [placeRat(0)], 14, (step) => [
      step === 1 ? jump : step === 2 ? down : idle,
    ]) as [Pawn];
    expect(rat.y).toBeGreaterThan(0.3);
    expect(rat.z).toBeCloseTo(findLaneZ(middle + 1, 5), 1);
  });

  test("stays in the yard", () => {
    const [rat] = run(createYard(), [placeRat(0)], 90, () => [up]) as [Pawn];
    expect(readRat(rat).lane).toBe(0);
    expect(rat.z).toBeCloseTo(findLaneZ(0, 5), 1);
  });

  test("does what was pressed while the connection was stuck", () => {
    const late: Input = { ...idle, missed: [down, idle, down, jump] };
    const [rat] = run(createYard(), [placeRat(0)], 1, () => [late]) as [Pawn];
    expect(readRat(rat).lane).toBe(middle + 2);
    expect(rat.velocityY).toBeGreaterThan(0);
  });
});

describe("a jump", () => {
  /** Jumps when the chest is this far in front of it. */
  function jumpOver(
    thing: Rubbish,
    gap: number,
    speed: number = ratRace.speed,
  ) {
    const start = placeRat(2, middle, { velocityX: speed });
    let isPressed = false;
    let pawns: readonly Pawn[] = [start];
    const yard = createYard([thing]);
    for (let step = 1; step < 90; step++) {
      const [rat] = pawns as [Pawn];
      const left = thing.x - thing.halfWidth - ratBody.chest - rat.x;
      const isDue: boolean = !isPressed && left <= gap;
      isPressed ||= isDue;
      pawns = yard.move(pawns, [isDue ? jump : idle], step);
    }
    return pawns[0] as Pawn;
  }

  test.each(["SACK", "FENCE"] as const)("gets over a %s", (kind) => {
    const rat = jumpOver(put(kind, 10), 1.2);
    expect(readRat(rat).broken).toBe(-1);
    expect(rat.x).toBeGreaterThan(18);
  });

  test("may be a quarter of a second too early or too late", () => {
    const works = range(60)
      .map((index) => index * 0.05)
      .filter((gap) => readRat(jumpOver(put("SACK", 10), gap)).broken < 0);
    const seconds = (Math.max(...works) - Math.min(...works)) / ratRace.speed;
    expect(seconds).toBeGreaterThan(0.25);
    // Whoever sees the snout touch it is almost too late, but only almost.
    expect(Math.min(...works)).toBeLessThan(0.5);
  });

  test("is no way over a bin", () => {
    const rat = jumpOver(put("BIN", 10), 1.2);
    expect(readRat(rat).broken).toBe(0);
  });

  test("waits for a rat that is still in the air or stumbles", () => {
    let jumps = 0;
    let before = 0;
    const count = ([pawn]: readonly Pawn[]) => {
      const speed = pawn?.velocityY ?? 0;
      if (speed > Math.max(5, before)) jumps++;
      before = speed;
    };
    // Pressed again five steps before it lands.
    const again = (step: number) => [step === 1 || step === 15 ? jump : idle];
    run(createYard(), [placeRat(0)], 40, again, count);
    expect(jumps).toBe(2);
    const dizzy = placeRat(0, middle, { staggerSteps: 6 });
    const [rat] = run(createYard(), [dizzy], 9, tap(jump, 2)) as [Pawn];
    expect(rat.y).toBeGreaterThan(0.3);
  });

  test("needs a new press every time", () => {
    let landings = 0;
    run(
      createYard(),
      [placeRat(0)],
      90,
      () => [jump],
      ([pawn], step) => {
        if (step > 25 && pawn?.velocityY !== 0) landings++;
      },
    );
    expect(landings).toBe(0);
  });
});

describe("rubbish", () => {
  /** Runs straight into something and tells how that went. */
  function runInto(thing: Rubbish) {
    const yard = createYard([thing]);
    let furthest = 0;
    let hitAt = 0;
    const [rat] = run(yard, [placeRat(4)], 90, undefined, ([pawn], step) => {
      if (pawn && readRat(pawn).broken === thing.id) hitAt ||= step;
      if (!hitAt) furthest = pawn?.x ?? 0;
    }) as [Pawn];
    const [free] = run(createYard(), [placeRat(4)], 90) as [Pawn];
    return { rat, furthest, lost: free.x - rat.x };
  }

  test("breaks and costs time, a bin much more than anything yellow", () => {
    const [sack, fence, bin] = [
      runInto(put("SACK", 10)),
      runInto(put("FENCE", 10)),
      runInto(put("BIN", 10)),
    ];
    for (const { rat, lost } of [sack, fence]) {
      expect(rat.x).toBeGreaterThan(12);
      expect(lost).toBeGreaterThan(1.5);
      expect(lost).toBeLessThan(3);
    }
    expect(bin.lost).toBeGreaterThan(2 * sack.lost);
    expect(bin.lost).toBeLessThan(8);
    // Nobody gets any deeper into a bin than the tip of the nose.
    expect(bin.furthest + ratBody.nose).toBeLessThan(10 - 0.55 + 0.01);
  });

  test("throws a rat back from a bin", () => {
    const yard = createYard([put("BIN", 10)]);
    let most = 0;
    let isThrownBack = false;
    run(yard, [placeRat(6)], 40, undefined, ([pawn]) => {
      if (!pawn) return;
      isThrownBack ||= pawn.velocityX < -1;
      if (readRat(pawn).broken < 0) most = pawn.x;
      else if (pawn.velocityX < 0)
        expect(pawn.x).toBeLessThanOrEqual(most + 0.25);
    });
    expect(isThrownBack).toBe(true);
  });

  test("lets whoever only touches a bin with the shoulder slip past", () => {
    const yard = createYard([put("BIN", 10)]);
    // In the middle of changing the lane, almost out of its way.
    const start = placeRat(8.2, middle + 1, { z: 0.86 });
    const [rat] = run(yard, [start], 30) as [Pawn];
    expect(readRat(rat).broken).toBe(-1);
    expect(rat.x).toBeCloseTo(8.2 + ratRace.speed, 0);
  });

  test("is never run through by anybody who turns into a bin from the side", () => {
    const bin = put("BIN", 10);
    const yard = createYard([bin]);
    for (const x of range(12).map((index) => 7 + index * 0.4)) {
      const start = placeRat(x, middle + 1);
      run(yard, [start], 40, tap(up, 3), ([pawn]) => {
        if (!pawn || readRat(pawn).broken >= 0) return;
        const isBeside =
          pawn.x + ratBody.nose > bin.x - bin.halfWidth + 0.35 &&
          pawn.x - ratBody.tail < bin.x + bin.halfWidth;
        // The shoulder may brush it, not more.
        const depth = Math.abs(pawn.z - bin.z);
        if (isBeside) expect(depth).toBeGreaterThan(bin.halfDepth);
      });
    }
  });

  test("is gone for everybody behind whoever broke it", () => {
    const yard = createYard([put("FENCE", 10)]);
    const rats = [placeRat(5), placeRat(2.8)];
    const [first, second] = run(yard, rats, 70) as [Pawn, Pawn];
    expect(readRat(first).broken).toBe(0);
    expect(readRat(second).broken).toBe(-1);
    // The way is free, so even the one who only sleeps gets past the other one.
    expect(second.x).toBeGreaterThan(first.x - 1);
  });

  test("stays broken once the server says so, but not before that step", () => {
    const yard = createYard([put("SACK", 10)]);
    yard.update({ gone: [[0, 40]] });
    const hitBefore = run(yard, [placeRat(4)], 39);
    expect(readRat(hitBefore[0] as Pawn).broken).toBe(0);
    yard.update({ gone: [[0, 10]] });
    const [free] = run(yard, [placeRat(4)], 60) as [Pawn];
    expect(readRat(free).broken).toBe(-1);
  });
});

describe("cheese", () => {
  const meal = { id: 7, lane: middle, x: 10, z: 0 };

  test("makes a rat faster for a while, whoever gets it first", () => {
    const yard = createYard([], [meal]);
    const [fast, late] = run(yard, [placeRat(4), placeRat(1.5)], 80) as [
      Pawn,
      Pawn,
    ];
    const [free] = run(createYard(), [placeRat(4)], 80) as [Pawn];
    expect(readRat(fast).eaten).toBe(7);
    expect(readRat(late).eaten).toBe(-1);
    expect(fast.x - free.x).toBeGreaterThan(1.5);
    expect(fast.x - free.x).toBeLessThan(3);
  });

  test("is easier to get than it looks, but not in the air", () => {
    const near = { ...meal, z: 0.85 };
    const eat = (inputs?: (step: number) => Input[]) =>
      readRat(run(createYard([], [near]), [placeRat(5)], 50, inputs)[0] as Pawn)
        .eaten;
    expect(eat()).toBe(7);
    expect(eat((step) => [step === 14 ? jump : idle])).toBe(-1);
  });
});

describe("a bite", () => {
  const pair = [placeRat(5, 1), placeRat(5.6, 2)];
  const biteAt = (when: number) => (step: number) => [
    step === when ? shove : idle,
  ];

  test("lets the other one stumble, and everybody knows who it was", () => {
    const yard = createYard();
    const [biter, bitten] = run(yard, pair, 1, biteAt(1)) as [Pawn, Pawn];
    expect(bitten).toMatchObject({ shovedBy: 0 });
    // Otherwise the frame would not know that somebody was hit.
    expect(bitten.staggerSteps).toBeLessThanOrEqual(staggerDuration);
    expect(biter.staggerSteps).toBe(0);
    const later = run(yard, pair, 40, biteAt(1)) as [Pawn, Pawn];
    expect(later[1]).not.toHaveProperty("shovedBy");
    const lost = later[0].x - later[1].x + 0.6;
    expect(lost).toBeGreaterThan(0.6);
    expect(lost).toBeLessThan(1.8);
  });

  test("comes a bit later if nobody was in reach when the key was pressed", () => {
    const yard = createYard();
    const chase = [placeRat(5, 2, { velocityX: 9 }), placeRat(7.25, 2)];
    const [, other] = run(yard, chase, 7, biteAt(1)) as [Pawn, Pawn];
    expect(other.shovedBy).toBe(0);
  });

  test("needs a new press, some time, and somebody in reach", () => {
    const yard = createYard();
    let bites = 0;
    let before = 0;
    run(
      yard,
      pair,
      100,
      () => [shove],
      ([, other]) => {
        const stagger = other?.staggerSteps ?? 0;
        if (stagger > before) bites++;
        before = stagger;
      },
    );
    expect(bites).toBe(1);
    const away = [placeRat(5, 0), placeRat(5, 4)];
    const [, other] = run(yard, away, 2, biteAt(1)) as [Pawn, Pawn];
    expect(other.staggerSteps).toBe(0);
    // Nobody bites backwards.
    const behind = [placeRat(7), placeRat(5.2)];
    const [, last] = run(yard, behind, 2, biteAt(1)) as [Pawn, Pawn];
    expect(last.staggerSteps).toBe(0);
  });

  test("two can bite each other at the same time", () => {
    const [one, other] = run(createYard(), pair, 1, () => [shove, shove]) as [
      Pawn,
      Pawn,
    ];
    expect(one.shovedBy).toBe(1);
    expect(other.shovedBy).toBe(0);
  });
});

describe("two rats in one lane", () => {
  test("squeeze past each other, and nobody is stopped", () => {
    const fast = placeRat(2, middle, { velocityX: 9 });
    const start = [fast, placeRat(6)];
    let closest = Infinity;
    const [one, other] = run(createYard(), start, 90, undefined, ([a, b]) => {
      if (!a || !b || Math.abs(a.x - b.x) > 1) return;
      closest = Math.min(closest, Math.abs(a.z - b.z));
    }) as [Pawn, Pawn];
    expect(other.x).toBeGreaterThan(6 + 2.9 * ratRace.speed);
    expect(one.x).toBeGreaterThan(2 + 2.9 * ratRace.speed);
    if (closest < Infinity) expect(closest).toBeGreaterThan(0.6);
  });

  test("end up side by side, in the lane or in the next one", () => {
    const start = [placeRat(5, 1), placeRat(5.2, 2)];
    const [one, other] = run(createYard(), start, 40, () => [
      idle,
      { ...up },
    ]) as [Pawn, Pawn];
    expect(Math.abs(one.z - other.z)).toBeGreaterThan(0.7);
  });
});

describe("the race", () => {
  test("whoever is behind is a bit faster", () => {
    const [first, last] = run(
      createYard(),
      [placeRat(30, 1), placeRat(15, 3)],
      60,
    ) as [Pawn, Pawn];
    expect(first.x - last.x).toBeLessThan(13);
    expect(first.x - last.x).toBeGreaterThan(8);
  });

  test("whoever arrives gets a place and does not stand in the way", () => {
    const start = [
      placeRat(ratRace.length - 3, 2),
      placeRat(ratRace.length - 1, 3),
      placeRat(ratRace.length - 1, 1),
      placeRat(ratRace.length - 40, 2),
    ];
    const pawns = run(createYard(), start, 120);
    // Two at the very same time share the first place.
    expect(pawns.map((pawn) => readRat(pawn).place)).toEqual([3, 1, 1, 0]);
    expect(rankRats(pawns)).toEqual([[1, 2], [0], [3]]);
    for (const pawn of pawns.slice(0, 3)) {
      expect(pawn.velocityX).toBeLessThan(0.3);
      expect(pawn.x).toBeGreaterThan(ratRace.length + 4);
    }
  });

  test("ends some seconds after the first one arrived", () => {
    const start = { figureCount: 3, random: createRandom(3) };
    const rules = createRatRaceRules(start);
    expect(rules.pawns).toHaveLength(3);
    let ahead: readonly Pawn[] = rules.pawns.map((pawn, position) => ({
      ...pawn,
      x: position === 0 ? ratRace.length - 1 : ratRace.length - 90,
    }));
    let steps = 0;
    while (!rules.isOver) {
      steps++;
      ahead = rules.step(ahead, [], steps);
    }
    expect(steps).toBeGreaterThan(ratRace.overtime);
    expect(steps).toBeLessThan(ratRace.overtime + stepsPerSecond);
    expect(rules.rank()[0]).toEqual([0]);
  });

  test("tells everybody what is broken, together with the step", () => {
    const rules = createRatRaceRules({
      figureCount: 4,
      random: createRandom(5),
    });
    const page = new Yard(rules.yard.rubbish.length ? readSeed(rules) : 0, 4);
    let { pawns } = rules;
    for (let step = 1; step < 400; step++) {
      const before = pawns;
      pawns = rules.step(pawns, [], step);
      // Whoever only knows the news gets to the same place.
      expect(page.move(before, [idle, idle, idle, idle], step)).toEqual(pawns);
      page.update(rules.details as { gone: [number, number][] });
    }
    const { gone } = rules.details as { gone: [number, number][] };
    expect(gone.length).toBeGreaterThan(10);
    expect(new Set(gone.map(([id]) => id)).size).toBe(gone.length);
  });
});

function readSeed({ details }: { readonly details?: unknown }): number {
  return (details as { seed: number }).seed;
}

test("nobody guesses that somebody else goes on to a second lane", () => {
  const [rat] = run(createYard(), [placeRat(0)], 2, () => [
    { ...down, shove: true },
  ]) as [Pawn];
  expect(guessRider(rat)).toEqual({ ...idle, shove: true });
});

describe("the yard", () => {
  const yards = range(60).flatMap((seed) => [
    new Yard(seed, 4),
    new Yard(seed, 6),
  ]);

  test("is the same for everybody who knows its number", () => {
    expect(new Yard(5, 4).rubbish).toEqual(new Yard(5, 4).rubbish);
    expect(new Yard(5, 4).rubbish).not.toEqual(new Yard(6, 4).rubbish);
  });

  test("always leaves a way, and time to get there", () => {
    for (const { rubbish, laneCount } of yards) {
      const rows = Map.groupBy(rubbish, ({ x }) => x);
      const places = [...rows.keys()].toSorted((one, other) => one - other);
      let open = range(laneCount);
      places.forEach((x, index) => {
        const bins = rows.get(x)?.filter(({ kind }) => kind === "BIN") ?? [];
        const next = range(laneCount).filter(
          (lane) => !bins.some((bin) => bin.lane === lane),
        );
        for (const lane of open) {
          const ways = next.map((other) => Math.abs(other - lane));
          expect(Math.min(...ways)).toBeLessThanOrEqual(2);
        }
        open = next;
        expect((places[index + 1] ?? Infinity) - x).toBeGreaterThan(8.5);
      });
      expect(Math.max(...places)).toBeLessThan(ratRace.length - 8);
      expect(places.length).toBeGreaterThan(14);
    }
  });

  test("is easy in the beginning", () => {
    for (const { rubbish, food } of yards) {
      const first = rubbish.filter(({ x }) => x === backyard.firstRow);
      expect(first.every(({ kind }) => kind === "SACK")).toBe(true);
      expect(food.some(({ x }) => x < backyard.firstRow + 6)).toBe(true);
    }
  });

  test("has everything in it, and nothing twice", () => {
    for (const { rubbish, food } of yards) {
      const kinds = new Set(rubbish.map(({ kind }) => kind));
      expect(kinds).toEqual(new Set(["BIN", "SACK", "FENCE"]));
      expect(food.length).toBeGreaterThan(5);
      const everything = [...rubbish, ...food];
      const numbers = new Set(everything.map(({ id }) => id));
      expect(numbers.size).toBe(everything.length);
    }
  });

  test.each([2, 3, 4, 5, 6])("has a lane for each of %i rats", (count) => {
    const rats = createRats(4, count);
    expect(new Set(rats.map((rat) => readRat(rat).lane)).size).toBe(count);
    const { halfDepth } = new Yard(4, count);
    for (const { z } of rats) {
      expect(Math.abs(z)).toBeLessThan(halfDepth - ratBody.halfDepth);
    }
  });

  test("is wider for five and six", () => {
    expect([2, 3, 4, 5, 6].map(countLanes)).toEqual([5, 5, 5, 6, 6]);
  });
});
