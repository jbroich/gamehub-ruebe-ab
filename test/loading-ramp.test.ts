import { describe, expect, test } from "vitest";
import {
  backZ,
  countBays,
  countLastBays,
  createLoadingRampRules,
  frontZ,
  loadingRamp,
  type LoadingRampDetails,
  planHauls,
  Ramp,
} from "../src/shared/minigames/loading-ramp.ts";
import {
  hasFallen,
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
  const rules = createLoadingRampRules({
    figureCount,
    random: createRandom(seed),
  });
  let pawns = rules.pawns;
  let step = 0;
  return {
    rules,
    ramp: rules.ramp,
    details: () => rules.details as LoadingRampDetails,
    now: () => step,
    pawnOf: (position: number) => pawns[position] as Pawn,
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
    passUntil(isReached: () => boolean) {
      while (!isReached()) {
        if (step > loadingRamp.lastStep) throw new Error("This never happens");
        this.pass(1);
      }
    },
  };
}

const unhurt = { falls: [0, 0, 0, 0], fellAt: [0, 0, 0, 0] };

/** A ramp about which everything is known already. */
function createKnownRamp(hauls: LoadingRampDetails["hauls"]): Ramp {
  return new Ramp({ figureCount: 4, hauls, ...unhurt });
}

const steady = { velocityX: 0, velocityY: 0, velocityZ: 0, staggerSteps: 0 };

/** Shoves the second one off the front edge with the help of the first one. */
function shoveOff(game: ReturnType<typeof startGame>, by = 0, victim = 1) {
  const bay = game.ramp.safeBaysAt(game.now())[0] ?? 0;
  const x = game.ramp.findBayX(bay);
  const looks = { ...steady, facingX: 0, facingZ: 1, shoveCoolDownSteps: 0 };
  game.place(by, { ...looks, x, y: 0, z: frontZ - 1.5 });
  game.place(victim, { ...looks, x, y: 0, z: frontZ - 0.4 });
  game.pass(
    1,
    range(4).map((at) => ({ shove: at === by })),
  );
  game.passUntil(() => hasFallen(game.pawnOf(victim)));
}

describe.each(figureCounts)("with %i figures", (figureCount) => {
  test("everybody begins on the ramp, with room around", () => {
    const { rules, ramp } = startGame(figureCount);
    const xs = rules.pawns.map(({ x }) => x);
    for (const x of xs) expect(Math.abs(x)).toBeLessThan(ramp.halfWidth - 0.6);
    xs.slice(1).forEach((x, index) => {
      expect(x - (xs[index] ?? 0)).toBeGreaterThan(1.8);
    });
    // Nobody is closer to an end than somebody else.
    expect(xs[0]).toBeCloseTo(-(xs.at(-1) ?? 0));
  });

  test("the ramp shrinks, but can always be crossed", () => {
    for (const seed of range(40)) {
      const hauls = planHauls(createRandom(seed), figureCount);
      const there = new Set(range(countBays(figureCount)));
      let fewest = there.size;
      for (const { kind, bay } of hauls) {
        if (kind === "LEAVE") expect(there.delete(bay)).toBe(true);
        else expect(there.has(bay)).toBe(false);
        if (kind === "ARRIVE") there.add(bay);
        const bays = [...there].toSorted();
        for (const [index, bay] of bays.slice(1).entries()) {
          expect(bay - (bays[index] ?? 0)).toBeLessThanOrEqual(2);
        }
        fewest = Math.min(fewest, there.size);
      }
      expect(fewest).toBe(countLastBays(figureCount));
      // Something happens until the end, but nothing that nobody sees anymore.
      const last = hauls.at(-1)?.step ?? 0;
      expect(last).toBeGreaterThan(loadingRamp.lastStep - 6 * stepsPerSecond);
      expect(last).toBeLessThan(loadingRamp.lastStep - stepsPerSecond);
    }
  });

  test("it is over in time, with a place for everybody", () => {
    const game = startGame(figureCount);
    game.pass(loadingRamp.lastStep - 1);
    expect(game.rules.isOver).toBe(false);
    game.pass(1);
    expect(game.rules.isOver).toBe(true);
    const ranked = game.rules.rank().flat().toSorted();
    expect(ranked).toEqual(range(figureCount));
  });
});

describe("a truck", () => {
  const leave = { kind: "LEAVE", bay: 2, step: 100 } as const;

  test("is announced long enough before it leaves, and never earlier", () => {
    const game = startGame();
    let known = 0;
    while (!game.rules.isOver) {
      game.pass(1);
      const { hauls } = game.details();
      for (const { step } of hauls.slice(known)) {
        const ahead = step - game.now();
        expect(ahead).toBeLessThanOrEqual(loadingRamp.announcedSteps);
        expect(ahead).toBeGreaterThan(1.5 * stepsPerSecond);
      }
      known = hauls.length;
    }
    expect(known).toBeGreaterThan(6);
  });

  test("takes its platform along, and somebody else brings one back", () => {
    const ramp = createKnownRamp([
      leave,
      { kind: "ARRIVE", bay: 2, step: 300 },
    ]);
    expect(ramp.offsetAt(2, 100)).toBe(0);
    expect(ramp.offsetAt(2, 115)).toBeGreaterThan(0.5);
    expect(ramp.offsetAt(2, 180)).toBeUndefined();
    expect(ramp.offsetAt(2, 285)).toBeGreaterThan(0.5);
    expect(ramp.offsetAt(2, 300)).toBe(0);
    expect(ramp.offsetAt(1, 180)).toBe(0);
    expect(ramp.safeBaysAt(90)).toEqual([0, 1, 3, 4]);
    expect(ramp.safeBaysAt(310)).toEqual([0, 1, 2, 3, 4]);
    expect(ramp.findUrgency(2, 99)).toBeGreaterThan(0.9);
    expect(ramp.findUrgency(1, 99)).toBe(0);
  });

  test("throws everybody off balance who stands on it, and takes them away", () => {
    const game = startGame();
    game.passUntil(() => game.details().hauls.length > 0);
    const [haul] = game.details().hauls;
    if (!haul) throw new Error("There is no truck");
    const x = game.ramp.findBayX(haul.bay);
    for (const at of range(4)) {
      const bay = game.ramp.safeBaysAt(game.now())[at % 3] ?? 0;
      game.place(at, { x: game.ramp.findBayX(bay), z: at < 3 ? 0 : 1.6 });
    }
    game.passUntil(() => game.now() === haul.step);
    game.place(0, { ...steady, x, z: 0.5, y: 0 });
    game.pass(1);
    expect(game.pawnOf(0).staggerSteps).toBeGreaterThan(10);
    game.passUntil(() => hasFallen(game.pawnOf(0)));
    expect(game.pawnOf(0).z).toBeGreaterThan(frontZ + 2);
    expect(game.details().lastLoss).toMatchObject({
      position: 0,
      isTaken: true,
    });
    expect(game.details().lastLoss?.by).toBeUndefined();
    // About a second passes until nobody gets back anymore.
    const seconds = (game.now() - haul.step) / stepsPerSecond;
    expect(seconds).toBeGreaterThan(0.9);
    expect(seconds).toBeLessThan(1.6);
  });
});

describe("the ramp", () => {
  test("lets fall whoever stands where a platform was", () => {
    const game = startGame();
    const [haul] = planHauls(createRandom(1), 4);
    if (!haul) throw new Error("There is no truck");
    game.pass(haul.step + 60);
    game.place(0, { ...steady, x: game.ramp.findBayX(haul.bay), z: 0, y: 0 });
    game.pass(1);
    expect(hasFallen(game.pawnOf(0))).toBe(true);
  });

  test("has holes everybody can jump over, even a bit too early", () => {
    for (const early of [0, 0.55]) {
      const ramp = createKnownRamp([{ kind: "LEAVE", bay: 2, step: 1 }]);
      const edge = ramp.findBayX(2) - loadingRamp.bayWidth / 2;
      let pawn = { ...startGame().pawnOf(0), x: edge - 1.8, z: 0 };
      for (let step = 200; step < 260; step++) {
        const jump = pawn.x > edge - early - 0.17;
        [pawn] = ramp.move([pawn], [{ ...idle, x: 1, jump }], step) as [Pawn];
        if (pawn.x > edge + loadingRamp.bayWidth + 1) break;
      }
      expect(hasFallen(pawn)).toBe(false);
      expect(pawn.x).toBeGreaterThan(edge + loadingRamp.bayWidth);
    }
  });

  test("has a wall at the back", () => {
    const game = startGame();
    game.pass(60, [{ z: -1 }]);
    expect(game.pawnOf(0).z).toBeGreaterThan(backZ);
    expect(hasFallen(game.pawnOf(0))).toBe(false);
  });
});

describe("whoever falls", () => {
  test("comes back through a gate within two seconds, where nobody is", () => {
    const game = startGame();
    shoveOff(game);
    const fellAt = game.now();
    game.passUntil(() => !hasFallen(game.pawnOf(1)));
    expect(game.now() - fellAt).toBeLessThan(2 * stepsPerSecond);
    const { x, z, velocityZ } = game.pawnOf(1);
    expect(z).toBeLessThan(backZ + 1);
    expect(velocityZ).toBeGreaterThan(1);
    for (const at of [0, 2, 3]) {
      expect(Math.abs(game.pawnOf(at).x - x)).toBeGreaterThan(1);
    }
    game.pass(20);
    expect(hasFallen(game.pawnOf(1))).toBe(false);
  });

  test("is counted, and whoever stands up there longest has the light", () => {
    const game = startGame();
    expect(game.ramp.leader).toBeUndefined();
    shoveOff(game, 0, 1);
    expect(game.details().falls).toEqual([0, 1, 0, 0]);
    expect(game.details().lastLoss).toMatchObject({ position: 1, by: 0 });
    // Three of them are still equally good.
    expect(game.ramp.leader).toBeUndefined();
    expect(game.rules.rank()).toEqual([[0, 2, 3], [1]]);
    for (const [fall, position] of [2, 3, 0].entries()) {
      game.passUntil(() => !hasFallen(game.pawnOf(position)));
      game.place(position, { ...steady, x: 0, z: frontZ + 2, y: 0 });
      game.pass(1);
      if (fall === 1) expect(game.ramp.leader).toBe(0);
    }
    // All of them fell once, and the first one has been back for longest.
    expect(game.rules.rank()).toEqual([[1], [2], [3], [0]]);
    expect(game.ramp.leader).toBe(1);
  });

  test("is not the fault of somebody who shoved them long ago", () => {
    const game = startGame();
    const x = game.ramp.findBayX(0);
    game.place(0, { ...steady, x, z: -1.6, facingZ: 1, facingX: 0 });
    game.place(1, { ...steady, x, z: -0.6 });
    game.pass(1, [{ shove: true }]);
    expect(game.pawnOf(1).staggerSteps).toBeGreaterThan(0);
    game.pass(loadingRamp.creditSeconds * stepsPerSecond);
    game.place(1, { ...steady, z: frontZ + 1, y: 0 });
    game.pass(1);
    expect(hasFallen(game.pawnOf(1))).toBe(true);
    expect(game.details().lastLoss?.by).toBeUndefined();
  });
});

test("whoever shoves somebody stumbles after them", () => {
  const game = startGame();
  const x = game.ramp.findBayX(1);
  const looks = { ...steady, x, y: 0, facingX: 0, facingZ: 1 };
  game.place(0, { ...looks, z: -1.6, shoveCoolDownSteps: 0 });
  game.place(1, { ...looks, z: -0.5 });
  game.pass(1, [{ shove: true }]);
  game.pass(20);
  expect(game.pawnOf(0).z).toBeGreaterThan(-0.7);
  // The victim gets further, but not over the edge from there.
  expect(game.pawnOf(1).z).toBeGreaterThan(0.5);
  expect(hasFallen(game.pawnOf(1))).toBe(false);
});

test("pages guess the way of their own pawn, even over a bad connection", () => {
  const server = createLoadingRampRules({
    figureCount: 3,
    random: createRandom(4),
  });
  const world = new World({
    starts: [...server.pawns],
    conditions: badConnection,
    readInput: createWanderers(3, { jumpShare: 0.2 }),
    arena: {
      server: server.step,
      page: () => new Ramp(server.details as LoadingRampDetails).move,
    },
  });
  const corrections: number[] = [];
  world.onCorrection = (_, meters) => corrections.push(meters);
  world.run(4500);
  const large = corrections.filter((meters) => meters > 0.3);
  expect(large.length / corrections.length).toBeLessThan(0.08);
});
