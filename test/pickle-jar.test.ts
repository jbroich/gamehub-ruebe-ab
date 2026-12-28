import { describe, expect, test } from "vitest";
import { findDistance } from "../src/shared/minigames/circle.ts";
import {
  countLastSlices,
  createPickleJarRules,
  findRidden,
  findSourness,
  findTilt,
  isLying,
  Jar,
  type PickleJarDetails,
  pickleJar,
} from "../src/shared/minigames/pickle-jar.ts";
import {
  bodyRadius,
  idle,
  type Input,
  type Pawn,
  stepsPerSecond,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { range } from "./duel.ts";
import { badConnection, createWanderers, World } from "./network.ts";

const figureCounts = [2, 3, 4, 5, 6];

function startGame(figureCount = 4, seed = 1) {
  const rules = createPickleJarRules({
    figureCount,
    random: createRandom(seed),
  });
  const { jar } = rules;
  let pawns = rules.pawns;
  let step = 0;
  return {
    rules,
    jar,
    now: () => step,
    pawnOf: (position: number) => pawns[position] as Pawn,
    pawns: () => pawns,
    sliceOf: (position: number) =>
      findRidden(pawns[position] as Pawn, jar.slicesAt(step)),
    /** Puts somebody somewhere else, without moving the others. */
    place(position: number, changes: Partial<Pawn>) {
      pawns = pawns.map((pawn, index) =>
        index === position ? { ...pawn, ...changes } : pawn,
      );
    },
    pass(count: number, inputs: Partial<Input>[] = []) {
      for (; count > 0; count--) {
        const complete = pawns.map((_, at) => ({ ...idle, ...inputs[at] }));
        pawns = rules.step(pawns, complete, ++step);
      }
    },
    /** Lets everybody stand in the middle of their slice, if they have one. */
    passUntil(isReached: () => boolean) {
      while (!isReached()) {
        if (step > pickleJar.lastStep) throw new Error("This never happens");
        this.pass(1);
      }
    },
  };
}

/** Where nothing floats at this moment. */
function findOpenPlace(jar: Jar, step: number) {
  const slices = jar.slicesAt(step);
  const places = range(400).map((index) => ({
    x: ((index % 20) - 9.5) * 0.5,
    z: (Math.floor(index / 20) - 9.5) * 0.5,
  }));
  const isOpen = (place: { x: number; z: number }) =>
    findDistance(place, { x: 0, z: 0 }) < jar.radius - 1 &&
    slices.every((slice) => findDistance(slice, place) > slice.radius + 0.9);
  const place = places.find(isOpen);
  if (!place) throw new Error("There is no vinegar to be seen");
  return place;
}

describe.each(figureCounts)("with %i figures", (figureCount) => {
  test("everybody begins on a slice of their own, all of the same size", () => {
    const game = startGame(figureCount);
    const mine = range(figureCount).map((at) => game.sliceOf(at)?.index);
    expect(new Set(mine).size).toBe(figureCount);
    expect(mine).not.toContain(undefined);
    const radii = mine.map((slice) => game.jar.radii[slice ?? 0]);
    expect(new Set(radii).size).toBe(1);
    game.pass(10);
    for (const at of range(figureCount)) {
      expect(isLying(game.pawnOf(at))).toBe(false);
    }
  });

  test("slices stay inside of the glass and out of each other", () => {
    for (const seed of range(4)) {
      const { jar } = startGame(figureCount, seed);
      for (let step = 0; step <= pickleJar.lastStep; step += 7) {
        const slices = jar.slicesAt(step).filter(({ isGone }) => !isGone);
        slices.forEach((slice, index) => {
          const reach = findDistance(slice, { x: 0, z: 0 }) + slice.radius;
          expect(reach).toBeLessThan(jar.radius);
          for (const other of slices.slice(index + 1)) {
            const gap =
              findDistance(slice, other) - slice.radius - other.radius;
            expect(gap).toBeGreaterThan(-0.15);
          }
        });
      }
    }
  });

  test("fewer and fewer slices are left, but never none", () => {
    const { jar } = startGame(figureCount);
    const countAt = (step: number) =>
      jar.slicesAt(step).filter(({ isGone }) => !isGone).length;
    expect(countAt(0)).toBe(figureCount + pickleJar.spareSlices);
    expect(countAt(pickleJar.firstLossStep)).toBe(countAt(0) - 1);
    const last = countLastSlices(figureCount);
    expect(countAt(pickleJar.lastStep)).toBe(last);
    expect(last).toBeGreaterThan(0);
    expect(last).toBeLessThan(figureCount);
  });

  test("it is over once the jar is full, with a place for everybody", () => {
    const game = startGame(figureCount);
    game.pass(pickleJar.lastStep - 1);
    expect(game.rules.isOver).toBe(false);
    game.pass(1);
    expect(game.rules.isOver).toBe(true);
    const ranked = game.rules.rank().flat().toSorted();
    expect(ranked).toEqual(range(figureCount));
  });
});

describe("a slice", () => {
  test("goes down below whoever stays, and comes back up", () => {
    const game = startGame();
    const slice = game.sliceOf(0)?.index ?? -1;
    const dryHeight = game.pawnOf(0).y;
    game.pass(60);
    expect(game.pawnOf(0).y).toBeLessThan(dryHeight);
    game.passUntil(() => isLying(game.pawnOf(0)));
    // So long, one figure can stand there.
    const seconds = game.now() / stepsPerSecond;
    expect(seconds).toBeGreaterThan(4);
    expect(seconds).toBeLessThan(8);
    expect(game.jar.sliceAt(slice, game.now()).isUnder).toBe(true);
    game.place(0, findOpenPlace(game.jar, game.now()));
    game.pass(pickleJar.divingSteps + pickleJar.risingSteps);
    const { isUnder, height, soak } = game.jar.sliceAt(slice, game.now());
    expect([isUnder, soak]).toEqual([false, 0]);
    expect(height).toBeCloseTo(pickleJar.sliceHeight);
  });

  test("carries two only half as long", () => {
    const measure = (riders: number) => {
      const game = startGame();
      const index = game.sliceOf(0)?.index ?? -1;
      for (const at of range(4).slice(riders)) {
        game.place(at, { ...findOpenPlace(game.jar, 0), y: 0 });
      }
      while (!game.jar.sliceAt(index, game.now()).isUnder) {
        const { x, z, height } = game.jar.sliceAt(index, game.now());
        // On both sides of the middle, so that nobody slides off.
        for (const at of range(riders)) {
          const aside = riders === 1 ? 0 : at === 0 ? -0.5 : 0.5;
          game.place(at, { x: x + aside, z, y: height, velocityY: 0 });
        }
        game.pass(1);
      }
      return game.now();
    };
    expect(measure(2) / measure(1)).toBeCloseTo(0.5, 1);
  });

  test("gets dry again as soon as nobody stands on it", () => {
    const game = startGame();
    const index = game.sliceOf(0)?.index ?? -1;
    game.pass(80);
    const wet = game.jar.sliceAt(index, game.now()).soak;
    expect(wet).toBeGreaterThan(0.3);
    game.place(0, { ...findOpenPlace(game.jar, game.now()), y: 0 });
    game.pass(40);
    const { soak } = game.jar.sliceAt(index, game.now());
    expect(soak).toBeLessThan(wet - 0.1);
  });

  test("tilts to where somebody stands, unless somebody else balances", () => {
    const game = startGame();
    const slice = game.jar.sliceAt(0, 0);
    const at = (x: number) => ({
      ...game.pawnOf(0),
      x: slice.x + x,
      z: slice.z,
    });
    expect(findTilt(slice, [at(0.8)]).x).toBeGreaterThan(0.5);
    expect(findTilt(slice, [at(0.8), at(-0.8)])).toEqual({ x: 0, z: 0 });
    // Whoever stands at the edge slides off without doing anything.
    game.place(0, { x: slice.x + 0.9, z: slice.z });
    game.pass(75);
    expect(isLying(game.pawnOf(0))).toBe(true);
  });

  test("suffers from everybody who jumps on it instead of standing still", () => {
    const measure = (jump: boolean) => {
      const game = startGame();
      while (!isLying(game.pawnOf(0))) {
        game.pass(1, [{ jump }]);
        // Nobody else comes by.
        for (const at of [1, 2, 3]) game.place(at, { x: 0, z: 0, y: 0 });
      }
      return game.now();
    };
    expect(measure(true)).toBeLessThan(0.8 * measure(false));
  });

  test("shows long before it falls apart that it will", () => {
    const { jar } = startGame();
    jar.lossSteps.forEach((lossStep, index) => {
      if (lossStep === Infinity) return;
      const { softSteps } = pickleJar;
      expect(jar.sliceAt(index, lossStep - softSteps).softness).toBe(0);
      expect(jar.sliceAt(index, lossStep - 30).softness).toBeGreaterThan(0.5);
      expect(jar.sliceAt(index, lossStep).isGone).toBe(true);
    });
  });
});

describe("whoever lies in the vinegar", () => {
  test("gets sour, and the later, the faster", () => {
    const game = startGame();
    game.place(0, { ...findOpenPlace(game.jar, 0), y: 0 });
    game.pass(30);
    const early = game.pawnOf(0).sourness ?? 0;
    expect(early).toBeCloseTo(pickleJar.firstSourness, 0);
    expect(game.pawnOf(1).sourness).toBe(0);
    const late = findSourness(pickleJar.lastStep) * stepsPerSecond;
    expect(late).toBeCloseTo(pickleJar.lastSourness);
    // One bad bath in the end costs more than two in the beginning.
    expect(late).toBeGreaterThan(2 * early);
  });

  test("paddles at half the pace and jumps back onto a slice", () => {
    const game = startGame(2);
    const open = findOpenPlace(game.jar, 0);
    game.place(0, { ...open, y: 0 });
    let ticks = 0;
    while (!game.sliceOf(0)) {
      const me = game.pawnOf(0);
      const slices = game.jar.slicesAt(game.now());
      const [goal] = slices.toSorted(
        (one, other) => findDistance(one, me) - findDistance(other, me),
      );
      if (!goal) throw new Error("There is no slice");
      const isClose = findDistance(goal, me) < goal.radius + 0.7;
      const x = Math.sign(goal.x - me.x);
      const z = Math.sign(goal.z - me.z);
      game.pass(1, [{ x, z, jump: isClose }]);
      const pace = Math.hypot(me.velocityX, me.velocityZ);
      if (isLying(me)) expect(pace).toBeLessThan(3);
      // Nobody lies around for longer than a few seconds.
      expect(++ticks).toBeLessThan(3 * stepsPerSecond);
    }
  });

  test("does not get any dryer by hopping", () => {
    const game = startGame(2);
    const open = findOpenPlace(game.jar, 0);
    for (const at of [0, 1]) game.place(at, { ...open, y: 0 });
    game.place(1, { x: -open.x, z: -open.z });
    game.pass(2);
    game.place(1, { ...findOpenPlace(game.jar, game.now()), y: 0.01 });
    game.pass(30, [{}, { jump: true }]);
    const [lying, hopping] = [0, 1].map((at) => game.pawnOf(at).sourness ?? 0);
    expect(hopping).toBeCloseTo(lying ?? 0, 0);
    expect(game.pawnOf(1).isWet).toBe(true);
  });

  test("never gets through the glass", () => {
    const game = startGame(2);
    game.place(0, { x: 0, z: 0, y: 0 });
    game.pass(200, [{ x: 1, z: 1 }]);
    const { x, z } = game.pawnOf(0);
    const limit = game.jar.radius - bodyRadius;
    expect(Math.hypot(x, z)).toBeLessThan(limit + 0.01);
  });

  test("can still push somebody off a slice", () => {
    const game = startGame();
    const slice = game.jar.startSlices[0] ?? 0;
    const { x, z } = game.jar.sliceAt(slice, 0);
    // Between the glass and the slice, looking to the middle.
    const reach = Math.hypot(x, z);
    const away = { x: x / reach, z: z / reach };
    game.place(1, {
      x: x + away.x * 1.3,
      z: z + away.z * 1.3,
      y: 0,
      facingX: -away.x,
      facingZ: -away.z,
    });
    game.pass(1, [{}, { shove: true }]);
    expect(game.pawnOf(0).staggerSteps).toBeGreaterThan(0);
    game.pass(20);
    expect(game.sliceOf(0)?.index).not.toBe(slice);
  });
});

describe("the end", () => {
  test("ranks by sourness, and equally sour ones share a place", () => {
    const game = startGame();
    game.pass(pickleJar.lastStep - 1);
    [30, 10, 30, 50].forEach((sourness, position) => {
      const { x, z, height } = game.jar.sliceAt(position, game.now());
      const place = { x, z, y: Math.max(0.3, height), velocityY: 1 };
      game.place(position, { ...place, sourness });
    });
    game.pass(1);
    expect(game.rules.rank()).toEqual([[1], [0, 2], [3]]);
  });

  test("lets the winner stand, and everybody else gets one last bath", () => {
    const game = startGame();
    game.pass(pickleJar.lastStep - 1);
    const slice = game.jar
      .slicesAt(game.now())
      .findIndex(({ isUnder }) => !isUnder);
    const { x, z, height } = game.jar.sliceAt(slice, game.now());
    for (const at of range(4)) game.place(at, { sourness: 40 });
    const open = findOpenPlace(game.jar, game.now());
    for (const at of range(4)) game.place(at, { ...open, y: 0 });
    game.place(1, { x, z, y: height, velocityY: 0, sourness: 0 });
    game.pass(1);
    const { end } = game.rules.details as PickleJarDetails;
    expect(end?.seats).toEqual([{ position: 1, slice }]);
    game.pass(2 * stepsPerSecond);
    expect(isLying(game.pawnOf(1))).toBe(false);
    // Whoever won has nothing to fear anymore, and nobody gets any sourer.
    expect(game.pawnOf(0).sourness).toBeCloseTo(40.2, 0);
  });
});

test("whoever wins while they paddle gets a slice in the end, too", () => {
  const game = startGame();
  game.pass(pickleJar.lastStep - 1);
  const open = findOpenPlace(game.jar, game.now());
  for (const at of range(4)) game.place(at, { ...open, y: 0, sourness: 50 });
  game.place(2, { sourness: 10 });
  game.pass(1);
  expect(game.rules.rank()[0]).toEqual([2]);
  game.pass(2 * stepsPerSecond);
  const slice = game.sliceOf(2);
  expect(slice).toBeDefined();
  expect(slice && findDistance(slice, game.pawnOf(2))).toBeLessThan(0.1);
  expect(game.sliceOf(0)).toBeUndefined();
});

test("the same seed always leads to the same drift, whoever asks when", () => {
  const { jar } = startGame(4, 9);
  const other = new Jar(jar.details);
  other.slicesAt(900);
  for (const step of [0, 33, 480, 900]) {
    expect(other.slicesAt(step)).toEqual(jar.slicesAt(step));
  }
});

test("pages guess the way of their own pawn, even over a bad connection", () => {
  const server = createPickleJarRules({
    figureCount: 3,
    random: createRandom(4),
  });
  const world = new World({
    starts: server.pawns.map((pawn) => pawn),
    conditions: badConnection,
    readInput: createWanderers(3, { jumpShare: 0.4 }),
    arena: {
      server: server.step,
      // The page hears about the slices a moment later than about the seed.
      page: () => new Jar(server.details).move,
    },
  });
  const corrections: number[] = [];
  world.onCorrection = (_, meters) => corrections.push(meters);
  world.run(8000);
  const large = corrections.filter((meters) => meters > 0.3);
  expect(large.length / corrections.length).toBeLessThan(0.08);
});
