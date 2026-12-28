import { describe, expect, test, vi } from "vitest";
import {
  createRatRaceRules,
  createRats,
  rankRats,
  ratRace,
  readRat,
  Yard,
} from "../src/shared/minigames/rat-race.ts";
import {
  idle,
  stepsPerSecond,
  type Input,
  type Pawn,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

vi.setConfig({ testTimeout: 20_000 });

const up: Input = { ...idle, z: -1 };
const jump: Input = { ...idle, jump: true };
const shove: Input = { ...idle, shove: true };

/** A yard without anything in it, except for what a test needs. */
function createYard(
  things: Partial<Pick<Yard, "rubbish" | "spots">> = {},
): Yard {
  const yard = new Yard(1);
  Object.assign(yard, { rubbish: [], spots: [], ...things });
  return yard;
}

const bag = {
  id: 0,
  kind: "BAG",
  x: 10,
  z: 0,
  halfWidth: 0.42,
  halfDepth: 0.72,
  height: 0.5,
} as const;
const bin = { ...bag, kind: "BIN", height: 1.4 } as const;

function placeRat(x: number, z: number, changes: Partial<Pawn> = {}): Pawn {
  const [rat] = createRats(1, 1) as [Pawn];
  return { ...rat, x, z, ...changes };
}
const running = { velocityX: 6.5 };

/** @param inputs What everybody does, or nothing for whoever does nothing. */
function run(
  yard: Yard,
  pawns: readonly Pawn[],
  steps: number,
  inputs: (step: number) => readonly Input[] = () => [],
  watch: (pawns: readonly Pawn[]) => void = () => {},
): readonly Pawn[] {
  for (let step = 1; step <= steps; step++) {
    const wanted = inputs(step);
    pawns = yard.move(
      pawns,
      pawns.map((_, position) => wanted[position] ?? idle),
      step,
    );
    watch(pawns);
  }
  return pawns;
}

describe("a rat", () => {
  test("runs by itself, and to where its rider steers it", () => {
    const yard = createYard();
    const [straight] = run(yard, [placeRat(0, 0)], 60) as [Pawn];
    expect(straight.x).toBeGreaterThan(9);
    expect(straight.z).toBe(0);
    const [steered] = run(yard, [placeRat(0, 0)], 30, () => [up]) as [Pawn];
    expect(steered.z).toBeLessThan(-1.5);
    expect(steered.x).toBeGreaterThan(3);
  });

  test("stays in the yard", () => {
    const [rat] = run(createYard(), [placeRat(0, 0)], 90, () => [up]) as [Pawn];
    expect(rat.z).toBeGreaterThan(-ratRace.halfDepth);
    expect(rat.x).toBeGreaterThan(8);
  });

  test("gets over a bag in time, but not over a bin", () => {
    const jumpAt = (thing: typeof bag | typeof bin) => {
      let crashes = 0;
      const yard = createYard({ rubbish: [thing] });
      const [rat] = run(
        yard,
        [placeRat(4, 0, running)],
        50,
        (step) => [step === 17 ? jump : idle],
        ([pawn]) => {
          if (pawn?.staggerSteps === ratRace.crashSteps) crashes++;
        },
      ) as [Pawn];
      return { rat, crashes };
    };
    const over = jumpAt(bag);
    expect(over.crashes).toBe(0);
    expect(over.rat.x).toBeGreaterThan(13);
    const against = jumpAt(bin);
    expect(against.crashes).toBe(1);
    expect(against.rat.x).toBeLessThan(bin.x);
  });

  test.each([bag, bin])(
    "that hit a $kind finds its way on its own, but loses time",
    (thing) => {
      const yard = createYard({ rubbish: [thing] });
      const [rat] = run(yard, [placeRat(4, 0.1, running)], 150) as [Pawn];
      expect(rat.x).toBeGreaterThan(thing.x + 5);
      const [free] = run(createYard(), [placeRat(4, 0, running)], 150);
      expect(rat.x).toBeLessThan((free?.x ?? 0) - 4);
    },
  );

  test("finds a way out even between a bin and the wall", () => {
    const rubbish = [
      { ...bin, z: 3.36 },
      { ...bin, id: 1, z: 1.68 },
    ];
    const yard = createYard({ rubbish });
    const [rat] = run(yard, [placeRat(4, 3.4, running)], 220) as [Pawn];
    expect(rat.x).toBeGreaterThan(bin.x + 3);
  });

  test.each([-0.4, 0.3, 0.8, 1.2, 1.9, 3])(
    "never gets stuck in front of several bins (%d)",
    (z) => {
      const rubbish = [bin, { ...bin, id: 1, z: 1.68 }];
      const yard = createYard({ rubbish });
      for (const input of [idle, up, { ...idle, z: 1 }]) {
        // Only at first, everybody presses the key that leads nowhere.
        const [rat] = run(yard, [placeRat(5, z, running)], 200, (step) => [
          step < 70 ? input : idle,
        ]) as [Pawn];
        expect(rat.x).toBeGreaterThan(bin.x + 3);
      }
    },
  );

  test("slides through grease instead of turning", () => {
    const turnOn = (kind: "GREASE" | "NOTHING") => {
      const spots =
        kind === "GREASE" ? [{ id: 0, kind, x: 5.5, z: 0 } as const] : [];
      const start = [placeRat(4.6, 0, running)];
      const yard = createYard({ spots });
      return run(yard, start, 9, () => [up])[0]?.z ?? 0;
    };
    expect(turnOn("GREASE")).toBeGreaterThan(turnOn("NOTHING") + 0.2);
  });
});

describe("food", () => {
  const spots = [{ id: 3, kind: "FOOD", x: 10, z: 1 }] as const;

  test("draws every rat that nobody steers, and stops it", () => {
    const yard = createYard({ spots });
    let mostAppetite = 0;
    const [rat] = run(
      yard,
      [placeRat(3, -0.6, running)],
      70,
      undefined,
      ([pawn]) => {
        if (pawn) mostAppetite = Math.max(mostAppetite, readRat(pawn).appetite);
      },
    ) as [Pawn];
    expect(mostAppetite).toBeGreaterThan(ratRace.food.steps - 3);
    expect(rat.x).toBeLessThan(11);
    expect(rat.z).toBeGreaterThan(0.2);
  });

  test("is over sooner if the rider kicks, and never tempts it twice", () => {
    const stepsUntilFree = (kick: boolean) => {
      const yard = createYard({ spots });
      let pawns: readonly Pawn[] = [placeRat(6, 1, running)];
      for (let step = 1; step < 200; step++) {
        const input = { ...idle, jump: kick && step % 6 < 2 };
        pawns = yard.move(pawns, [input], step);
        const [rat] = pawns as [Pawn];
        if (readRat(rat).knownFood === 3) return { step, pawns, yard };
      }
      throw new Error("It is still eating");
    };
    const [patient, kicked] = [stepsUntilFree(false), stepsUntilFree(true)];
    expect(kicked.step).toBeLessThan(patient.step - 20);
    const [later] = run(patient.yard, patient.pawns, 40) as [Pawn];
    expect(later.x).toBeGreaterThan(14);
  });

  test("is no reason to stop for whoever steers around it", () => {
    const yard = createYard({ spots });
    const [rat] = run(yard, [placeRat(3, -0.6, running)], 60, (step) => [
      step < 20 ? up : idle,
    ]) as [Pawn];
    expect(rat.x).toBeGreaterThan(13);
  });
});

describe("a bite", () => {
  const pair = [placeRat(5, -0.5, running), placeRat(5.6, 0.7, running)];
  const biteOnce = (step: number) => [step === 1 ? shove : idle];

  test("makes the other rat faster, and nobody can steer it", () => {
    const yard = createYard();
    const [biter, bitten] = run(yard, pair, 2, biteOnce) as [Pawn, Pawn];
    expect(readRat(bitten).madness).toBeGreaterThan(0);
    expect(readRat(biter).madness).toBe(0);
    expect(biter.shoveCoolDownSteps).toBeGreaterThan(0);
    const steered = (input: Input) =>
      run(yard, pair, 30, (step) => [
        ...biteOnce(step),
        // From the moment on in which it is bitten.
        step > 1 ? input : idle,
      ])[1]?.z;
    expect(steered(up)).toBe(steered(idle));
    const later = run(yard, pair, 38, biteOnce);
    expect(later[1]?.x).toBeGreaterThan((later[0]?.x ?? 0) + 1.5);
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
        const madness = other ? readRat(other).madness : 0;
        if (madness > before) bites++;
        before = madness;
      },
    );
    expect(bites).toBe(1);
    const away = [placeRat(5, -3, running), placeRat(5, 3, running)];
    const [, other] = run(yard, away, 2, biteOnce) as [Pawn, Pawn];
    expect(readRat(other).madness).toBe(0);
    // Nobody bites backwards.
    const behind = [placeRat(7, 0, running), placeRat(5.2, 0, running)];
    const [, last] = run(yard, behind, 2, biteOnce) as [Pawn, Pawn];
    expect(readRat(last).madness).toBe(0);
  });

  test("two can bite each other at the same time", () => {
    const [one, other] = run(createYard(), pair, 2, (step) =>
      step === 1 ? [shove, shove] : [],
    ) as [Pawn, Pawn];
    expect(readRat(one).madness).toBeGreaterThan(0);
    expect(readRat(other).madness).toBeGreaterThan(0);
  });

  test("is over once the mad rat hits something", () => {
    const yard = createYard({ rubbish: [{ ...bin, x: 9, halfDepth: 4 }] });
    let hadCrash = false;
    run(yard, pair, 60, biteOnce, ([, other]) => {
      if (other?.staggerSteps !== ratRace.crashSteps) return;
      hadCrash = true;
      expect(readRat(other).madness).toBe(0);
    });
    expect(hadCrash).toBe(true);
  });
});

describe("the race", () => {
  test("whoever is behind is a bit faster", () => {
    const [first, last] = run(
      createYard(),
      [placeRat(30, -2, running), placeRat(15, 2, running)],
      60,
    ) as [Pawn, Pawn];
    expect(first.x - last.x).toBeLessThan(13);
    expect(first.x - last.x).toBeGreaterThan(8);
  });

  test("whoever arrives gets a place and does not stand in the way", () => {
    const start = [
      placeRat(ratRace.length - 3, 0, running),
      placeRat(ratRace.length - 1, 1, running),
      placeRat(ratRace.length - 1, -1, running),
      placeRat(ratRace.length - 40, 0, running),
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

  test("ends once only one is missing, or some seconds after the first", () => {
    const { pawns, step } = createRatRaceRules({
      figureCount: 3,
      random: createRandom(3),
    });
    expect(pawns).toHaveLength(3);
    const rules = createRatRaceRules({
      figureCount: 3,
      random: createRandom(3),
    });
    let ahead: readonly Pawn[] = pawns.map((pawn, position) => ({
      ...pawn,
      ...running,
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
    expect(step).toBeTypeOf("function");
  });
});

describe("the yard", () => {
  const yards = Array.from({ length: 60 }, (_, seed) => new Yard(seed));

  test("is the same for everybody who knows its number", () => {
    expect(new Yard(5).rubbish).toEqual(new Yard(5).rubbish);
    expect(new Yard(5).rubbish).not.toEqual(new Yard(6).rubbish);
  });

  test("always leaves a way, and everything can be seen in time", () => {
    for (const { rubbish } of yards) {
      const rows = Map.groupBy(rubbish, ({ x }) => x);
      const places = [...rows.keys()].toSorted((one, other) => one - other);
      places.forEach((x, index) => {
        const bins = rows.get(x)?.filter(({ kind }) => kind === "BIN") ?? [];
        expect(bins.length).toBeLessThanOrEqual(3);
        // Enough to land and to steer before the next one.
        const next = places[index + 1] ?? Infinity;
        expect(next - x).toBeGreaterThan(8);
      });
      expect(Math.max(...places)).toBeLessThan(ratRace.length - 8);
      expect(places.length).toBeGreaterThan(14);
    }
  });

  test("has everything in it, sooner or later", () => {
    const kinds = new Set<string>();
    for (const { rubbish, spots } of yards) {
      for (const { kind } of [...rubbish, ...spots]) kinds.add(kind);
    }
    expect(kinds).toEqual(new Set(["BIN", "BAG", "FENCE", "FOOD", "GREASE"]));
  });

  test.each([2, 3, 4, 5, 6])("has room for %i rats at the start", (count) => {
    const rats = createRats(4, count);
    const places = rats.map(({ z }) => z).toSorted((one, two) => one - two);
    places.forEach((z, index) => {
      expect(Math.abs(z)).toBeLessThan(ratRace.halfDepth - 0.4);
      const next = places[index + 1] ?? Infinity;
      expect(next - z).toBeGreaterThan(1.3);
    });
  });
});
