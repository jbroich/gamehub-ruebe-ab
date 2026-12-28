import { describe, expect, test } from "vitest";
import {
  bottleHunt,
  type BottleHuntDetails,
  counterFromZ,
  counterToZ,
  createAlleyMove,
  createBottleHuntRules,
  findAlleyHalfWidth,
  findLoad,
  findMachines,
  findPace,
  findWorth,
  isAtCounter,
  type MachineState,
} from "../src/shared/minigames/bottle-hunt.ts";
import {
  idle,
  type Input,
  type Pawn,
  stepsPerSecond,
  walkSpeed,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { range } from "./duel.ts";
import { badConnection, createWanderers, World } from "./network.ts";

const still = { velocityX: 0, velocityY: 0, velocityZ: 0, staggerSteps: 0 };

function startGame(figureCount = 4, seed = 1) {
  const rules = createBottleHuntRules({
    figureCount,
    random: createRandom(seed),
  });
  let pawns = rules.pawns;
  let step = 0;
  return {
    rules,
    machines: findMachines(figureCount),
    details: () => rules.details as BottleHuntDetails,
    machine: (index: number) =>
      (rules.details as BottleHuntDetails).machines[index] as MachineState,
    now: () => step,
    pawnOf: (position: number) => pawns[position] as Pawn,
    place(position: number, changes: Partial<Pawn>) {
      pawns = pawns.map((pawn, index) =>
        index === position ? { ...pawn, ...still, ...changes } : pawn,
      );
    },
    pass(count: number, inputs: Partial<Input>[] = []) {
      for (; count > 0; count--) {
        const complete = pawns.map((_, at) => ({ ...idle, ...inputs[at] }));
        pawns = rules.step(pawns, complete, ++step);
      }
    },
  };
}

/** Puts somebody in front of a machine, with some bottles. */
function queueUp(
  game: ReturnType<typeof startGame>,
  position: number,
  load: number,
  index = 0,
) {
  const x = game.machines[index]?.x ?? 0;
  game.place(position, { x, z: counterFromZ + 0.7, load, facingZ: -1 });
}

/** Where nobody finds a bottle and nobody is in anybody's way. */
function sendAway(game: ReturnType<typeof startGame>, ...positions: number[]) {
  positions.forEach((position, index) => {
    game.place(position, { x: index * 1.2 - 1, z: 2.9, y: 5 + index });
  });
}

describe.each([2, 3, 4, 5, 6])("with %i figures", (figureCount) => {
  test("everybody begins in a row without any bottles", () => {
    const { rules } = startGame(figureCount);
    const width = findAlleyHalfWidth(figureCount);
    const xs = rules.pawns.map(({ x }) => x);
    expect(xs[0]).toBeCloseTo(-(xs.at(-1) ?? 0));
    for (const pawn of rules.pawns) {
      expect(Math.abs(pawn.x)).toBeLessThan(width - 0.5);
      expect(findLoad(pawn)).toBe(0);
    }
  });

  test("bottles never lie inside of a machine or behind a wall", () => {
    const game = startGame(figureCount, 3);
    const inputs = range(figureCount).map((at) => ({
      x: at % 2 ? 1 : -1,
      z: at % 3 ? 1 : -1,
      shove: true,
    }));
    for (let round = 0; round < 40; round++) {
      game.pass(
        10,
        inputs.map((input) => ({ ...input, shove: round % 2 === 0 })),
      );
      for (const { x, z } of game.details().bottles) {
        expect(Math.abs(x)).toBeLessThan(findAlleyHalfWidth(figureCount));
        expect(Math.abs(z)).toBeLessThan(bottleHunt.halfDepth);
        for (const machine of game.machines) {
          const isInside =
            Math.abs(x - machine.x) < machine.halfWidth && z < counterFromZ;
          expect(isInside).toBe(false);
        }
      }
    }
  });

  test("it is over in time, with a place for everybody", () => {
    const game = startGame(figureCount);
    game.pass(bottleHunt.lastStep);
    expect(game.rules.isOver).toBe(true);
    const ranked = game.rules.rank().flat().toSorted();
    expect(ranked).toEqual(range(figureCount));
  });
});

describe("bottles", () => {
  test("are picked up by whoever walks over them", () => {
    const game = startGame();
    const [bottle] = game.details().bottles;
    if (!bottle) throw new Error("There is no bottle");
    sendAway(game, 1, 2, 3);
    game.place(0, { x: bottle.x, z: bottle.z });
    game.pass(1);
    expect(findLoad(game.pawnOf(0))).toBeGreaterThan(0);
    const ids = game.details().bottles.map(({ id }) => id);
    expect(ids).not.toContain(bottle.id);
  });

  test("make slow, but nobody ever stands still", () => {
    expect(findPace(0)).toBe(1);
    expect(findPace(5)).toBeLessThan(0.7);
    expect(findPace(20)).toBe(bottleHunt.slowest);
    const move = createAlleyMove(4);
    const run = (load: number) => {
      let pawns = [{ ...startGame().pawnOf(0), x: -4, z: 2, load }];
      for (let step = 1; step <= 30; step++) {
        pawns = move(
          pawns,
          [{ ...idle, x: 1, z: 0.001 }],
          step,
        ) as typeof pawns;
      }
      return pawns[0]?.velocityX ?? 0;
    };
    expect(run(0)).toBeCloseTo(walkSpeed, 1);
    expect(run(6)).toBeCloseTo(walkSpeed * findPace(6), 1);
  });

  test("fall down after a shove, but not all of them, and some break", () => {
    const game = startGame();
    sendAway(game, 2, 3);
    game.place(0, { x: -0.6, z: 1, facingX: 1, facingZ: 0 });
    game.place(1, { x: 0.5, z: 1, load: 8 });
    const before = game.details().bottles.length;
    game.pass(1, [{ shove: true }]);
    const left = findLoad(game.pawnOf(1));
    expect(left).toBeGreaterThan(0);
    expect(left).toBeLessThan(5);
    const news = game.details().bottles.filter(({ from }) => from);
    expect(news.length).toBeGreaterThan(1);
    expect(news.length).toBeLessThan(8 - left);
    expect(game.details().bottles.length).toBeGreaterThan(before - 3);
    // Whoever shoved has no hand free, so the others get there first.
    game.pass(bottleHunt.spillSteps);
    expect(findLoad(game.pawnOf(0))).toBe(0);
  });

  test("keep coming, but not while somebody hoards them", () => {
    const game = startGame();
    for (const at of range(4)) game.place(at, { load: 10, y: 5, x: at - 2 });
    const before = game.details().bottles.length;
    for (let round = 0; round < 60; round++) {
      for (const at of range(4)) game.place(at, { load: 10, y: 5, x: at - 2 });
      game.pass(1);
    }
    expect(game.details().bottles.length).toBe(before);
    for (let round = 0; round < 120; round++) {
      for (const at of range(4)) game.place(at, { load: 0, y: 5, x: at - 2 });
      game.pass(1);
    }
    expect(game.details().bottles.length).toBeGreaterThanOrEqual(before);
  });
});

describe("a machine", () => {
  test("takes one bottle after the other, and pays more for a whole tower", () => {
    const game = startGame();
    sendAway(game, 1, 2, 3);
    queueUp(game, 0, 5);
    game.pass(bottleHunt.greetSteps - 1);
    expect(findLoad(game.pawnOf(0))).toBe(5);
    game.pass(2 + 4 * bottleHunt.feedSteps);
    expect(findLoad(game.pawnOf(0))).toBe(0);
    const worths = range(5).map((streak) => findWorth(streak, 1));
    const sum = worths.reduce((one, other) => one + other);
    expect(game.details().points[0]).toBe(sum);
    expect(sum).toBeGreaterThan(5);
  });

  test("serves only one at a time, and forgets them when they are shoved", () => {
    const game = startGame();
    sendAway(game, 2, 3);
    queueUp(game, 0, 6);
    game.pass(bottleHunt.greetSteps + 2);
    expect(game.machine(0).customer).toBe(0);
    game.place(1, {
      x: (game.machines[0]?.x ?? 0) + 0.9,
      z: counterToZ - 0.1,
      load: 3,
      facingX: -1,
      facingZ: 0,
    });
    game.pass(1);
    expect(game.machine(0).customer).toBe(0);
    const { x, z } = game.pawnOf(0);
    game.place(1, { x: x + 1, z, facingX: -1, facingZ: 0, load: 3 });
    game.pass(1, [{}, { shove: true }]);
    expect(game.pawnOf(0).staggerSteps).toBeGreaterThan(0);
    expect(game.machine(0).customer).not.toBe(0);
    expect(game.machine(0).streak).toBe(0);
  });

  test("jams after a while, and only kicks help", () => {
    const game = startGame();
    sendAway(game, 1, 2, 3);
    let fed = 0;
    while (game.machine(0).kicksLeft === 0) {
      queueUp(game, 0, 5);
      game.pass(1);
      expect(++fed).toBeLessThan(20 * stepsPerSecond);
    }
    const { points } = game.details();
    queueUp(game, 0, 5);
    game.pass(3 * bottleHunt.feedSteps);
    expect(game.details().points).toEqual(points);
    for (let kick = bottleHunt.kicksNeeded; kick > 0; kick--) {
      expect(game.machine(0).kicksLeft).toBe(kick);
      queueUp(game, 0, 5);
      game.pass(1, [{ z: -1, shove: true }]);
      game.pass(30);
    }
    expect(game.machine(0).kicksLeft).toBe(0);
    game.pass(bottleHunt.greetSteps + bottleHunt.feedSteps);
    expect(game.details().points[0]).toBeGreaterThan(points[0] ?? 0);
  });

  test("does not care about its neighbor", () => {
    const [left, right] = findMachines(4);
    if (!left || !right) throw new Error("There are not two machines");
    expect(left.x).toBe(-right.x);
    const place = { x: left.x, z: counterFromZ + 0.5 };
    expect(isAtCounter(place, left)).toBe(true);
    expect(isAtCounter(place, right)).toBe(false);
  });
});

test("in the end, everything counts double", () => {
  const { lastStep, finalSteps } = bottleHunt;
  expect(findWorth(0, lastStep - finalSteps)).toBe(1);
  expect(findWorth(0, lastStep - finalSteps + 1)).toBe(2);
  expect(findWorth(4, lastStep)).toBe(2 * findWorth(4, 1));
});

test("pages guess the way of their own pawn, even over a bad connection", () => {
  const server = createBottleHuntRules({
    figureCount: 3,
    random: createRandom(4),
  });
  const world = new World({
    starts: [...server.pawns],
    conditions: badConnection,
    readInput: createWanderers(3),
    arena: { server: server.step, page: () => createAlleyMove(3) },
  });
  const corrections: number[] = [];
  world.onCorrection = (_, meters) => corrections.push(meters);
  world.run(8000);
  // The page learns a moment later how much it carries, and that is all.
  const large = corrections.filter((meters) => meters > 0.3);
  expect(large.length / corrections.length).toBeLessThan(0.08);
});
