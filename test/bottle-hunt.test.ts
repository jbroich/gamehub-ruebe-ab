import { describe, expect, test } from "vitest";
import {
  bottleHunt,
  type BottleHuntDetails,
  createAlleyMove,
  createBottleHuntRules,
  findLoad,
  findMachines,
  findPace,
  findYard,
  isAtCounter,
  type MachineState,
} from "../src/shared/minigames/bottle-hunt.ts";
import { findDistance } from "../src/shared/minigames/circle.ts";
import {
  bodyRadius,
  idle,
  type Input,
  type Pawn,
  walkSpeed,
  wayFrom,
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
  const { x = 0, z = 0 } = game.machines[index]?.counter ?? {};
  game.place(position, { x, z, load });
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
    const { halfWidth: width } = findYard(figureCount);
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
      const { halfWidth, halfDepth } = findYard(figureCount);
      for (const { x, z } of game.details().bottles) {
        expect(Math.abs(x)).toBeLessThan(halfWidth);
        expect(Math.abs(z)).toBeLessThan(halfDepth);
        for (const part of game.machines.flatMap((it) => it.obstacles)) {
          expect(wayFrom(part, x, z).distance).toBeGreaterThan(0.3);
        }
      }
    }
  });

  test("there is room, and more machines for more figures", () => {
    const { halfWidth, halfDepth } = findYard(figureCount);
    const area = (4 * halfWidth * halfDepth) / figureCount;
    // So many square meters for each of them.
    expect(area).toBeGreaterThan(27);
    const machines = findMachines(figureCount);
    expect(machines).toHaveLength(figureCount < 5 ? 2 : 3);
    for (const machine of machines) {
      const { counter, obstacles } = machine;
      // Everybody can stand there, and nobody has to touch the machine.
      expect(isAtCounter(counter, machine)).toBe(true);
      const distance = Math.min(
        ...obstacles.map(
          (part) => wayFrom(part, counter.x, counter.z).distance,
        ),
      );
      expect(distance).toBeGreaterThan(bodyRadius);
      expect(distance).toBeLessThan(1.05);
      expect(Math.abs(counter.x)).toBeLessThan(halfWidth - bodyRadius);
      // On both sides, instead of next to each other.
      for (const other of machines) {
        if (other === machine) continue;
        expect(findDistance(counter, other.counter)).toBeGreaterThan(4.5);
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
    expect(findPace(7)).toBeLessThan(0.7);
    expect(findPace(20)).toBe(bottleHunt.slowest);
    const move = createAlleyMove(4);
    const run = (load: number) => {
      let pawns = [{ ...startGame().pawnOf(0), x: -5, z: 2, load }];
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

  test("fall down after a shove, but not all of them", () => {
    const game = startGame();
    sendAway(game, 2, 3);
    game.place(0, { x: -0.6, z: 1, facingX: 1, facingZ: 0 });
    game.place(1, { x: 0.5, z: 1, load: 8 });
    game.pass(1, [{ shove: true }]);
    const left = findLoad(game.pawnOf(1));
    const news = game.details().bottles.filter(({ from }) => from);
    expect(left).toBeGreaterThan(4);
    // Every single one of them is still there.
    expect(news.length).toBe(8 - left);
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
  test("takes one bottle after the other, and pays for all of them", () => {
    const game = startGame();
    sendAway(game, 1, 2, 3);
    queueUp(game, 0, 5);
    game.pass(bottleHunt.greetSteps - 1);
    expect(findLoad(game.pawnOf(0))).toBe(5);
    for (const taken of range(5)) {
      game.pass(taken === 0 ? 2 : bottleHunt.feedSteps);
      expect(findLoad(game.pawnOf(0))).toBe(4 - taken);
      expect(game.machine(0).count).toBe(taken + 1);
      // Nobody sees any money before the last one.
      expect(game.details().points[0]).toBe(0);
    }
    game.pass(1);
    expect(game.details().points[0]).toBe(5);
    expect(game.machine(0).paid).toMatchObject({ position: 0, count: 5 });
    expect(game.machine(0).customer).toBeUndefined();
  });

  test("answers at once: the first bottle is gone within half a second", () => {
    const { greetSteps, feedSteps } = bottleHunt;
    expect(greetSteps).toBeLessThanOrEqual(12);
    // Slow enough to be counted along.
    expect(feedSteps).toBeGreaterThanOrEqual(5);
  });

  test("pays what it has if somebody leaves, or is shoved away", () => {
    for (const isShoved of [false, true]) {
      const game = startGame();
      sendAway(game, 2, 3);
      queueUp(game, 0, 6);
      sendAway(game, 1);
      while (game.machine(0).count < 2) game.pass(1);
      if (isShoved) {
        const { x, z } = game.pawnOf(0);
        game.place(1, { x: x + 1, z, facingX: -1, facingZ: 0, y: 0 });
        game.pass(1, [{}, { shove: true }]);
        expect(game.pawnOf(0).staggerSteps).toBeGreaterThan(0);
      } else game.place(0, { x: 0, z: 0 });
      game.pass(1);
      expect(game.details().points[0]).toBe(2);
    }
  });

  test("serves only one at a time", () => {
    const game = startGame();
    sendAway(game, 2, 3);
    queueUp(game, 0, 6);
    game.pass(bottleHunt.greetSteps + 2);
    const { x = 0, z = 0 } = game.machines[0]?.counter ?? {};
    game.place(1, { x: x + 1.05, z, load: 3 });
    game.pass(1);
    expect(game.machine(0).customer).toBe(0);
    game.pass(3 * bottleHunt.feedSteps);
    expect(findLoad(game.pawnOf(1))).toBeGreaterThanOrEqual(3);
  });

  test("still pays whoever is there when the yard closes", () => {
    const game = startGame();
    sendAway(game, 1, 2, 3);
    const { lastStep, greetSteps, feedSteps } = bottleHunt;
    game.pass(lastStep - greetSteps - 2 * feedSteps - 2);
    const before = game.details().points[0] ?? 0;
    queueUp(game, 0, 9);
    game.pass(greetSteps + 2 * feedSteps + 2);
    expect(game.rules.isOver).toBe(true);
    expect(game.details().points[0]).toBeGreaterThan(before);
  });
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
