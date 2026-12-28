import { describe, expect, test } from "vitest";
import { findDistance, middle } from "../src/shared/minigames/circle.ts";
import {
  createFryingPanRules,
  findPain,
  findRooms,
  findWave,
  fryingPan,
  type FryingPanDetails,
  isCool,
  isGlowing,
  lastStep,
  Pan,
  waves,
} from "../src/shared/minigames/frying-pan.ts";
import {
  bodyRadius,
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
  const rules = createFryingPanRules({
    figureCount,
    random: createRandom(seed),
  });
  let pawns = rules.pawns;
  let step = 0;
  return {
    rules,
    pan: rules.pan,
    details: () => rules.details as FryingPanDetails,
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

const [firstWave] = waves as [(typeof waves)[number]];

describe("the waves", () => {
  test("follow each other faster and faster, but never without a warning", () => {
    waves.slice(1).forEach((wave, index) => {
      const before = waves[index] ?? firstWave;
      expect(wave.from).toBe(before.coolsAt + fryingPan.restSteps);
      const warning = wave.glowsAt - wave.from;
      expect(warning).toBeLessThanOrEqual(before.glowsAt - before.from);
      // Enough to notice it and to run across half of the pan.
      expect(warning).toBeGreaterThan(1.5 * stepsPerSecond);
    });
    expect(lastStep / stepsPerSecond).toBeGreaterThan(30);
    expect(lastStep / stepsPerSecond).toBeLessThan(42);
  });

  test("glow for longer than anybody can jump", () => {
    const game = startGame();
    let airSteps = 0;
    game.pass(
      1,
      range(4).map(() => ({ jump: true })),
    );
    while (game.pawnOf(0).y > 0) {
      game.pass(1);
      airSteps++;
    }
    expect(fryingPan.glowSteps).toBeGreaterThan(airSteps + 5);
  });

  test("hurt twice as much in the end", () => {
    expect(findPain(firstWave.glowsAt)).toBe(1);
    expect(findPain(waves.at(-1)?.glowsAt ?? 0)).toBe(2);
  });
});

describe.each([2, 3, 4, 5, 6])("with %i figures", (figureCount) => {
  test("the cool spots are fair: not too close, not too far, not on the rim", () => {
    for (const seed of range(6)) {
      const game = startGame(figureCount, seed + 1);
      game.pass(lastStep);
      const { spots } = game.details();
      expect(spots).toHaveLength(fryingPan.waveCount);
      spots.forEach((wave, number) => {
        const warning =
          (waves[number]?.glowsAt ?? 0) - (waves[number]?.from ?? 0);
        for (const spot of wave) {
          const reach = findDistance(spot, middle) + spot.radius;
          expect(reach).toBeLessThanOrEqual(game.pan.radius - bodyRadius);
          for (const before of spots[number - 1] ?? []) {
            const way = findDistance(spot, before);
            expect(way).toBeGreaterThan(1.2);
            // Whoever starts at once gets there with some time to spare.
            const seconds = (way - spot.radius) / walkSpeed;
            expect(seconds).toBeLessThan(warning / stepsPerSecond - 0.35);
          }
        }
      });
    }
  });

  test("there is room for everybody at first, and for fewer later", () => {
    const countRoom = (wave: number) =>
      findRooms(figureCount, wave).reduce((sum, room) => sum + room, 0);
    expect(countRoom(0)).toBe(figureCount);
    expect(countRoom(3)).toBe(Math.max(1, figureCount - 1));
    expect(countRoom(9)).toBe(Math.max(1, figureCount - 2));
  });

  test("it is over in time, with a place for everybody", () => {
    const game = startGame(figureCount);
    game.pass(lastStep);
    expect(game.rules.isOver).toBe(true);
    const ranked = game.rules.rank().flat().toSorted();
    expect(ranked).toEqual(range(figureCount));
  });
});

describe("a cool spot", () => {
  test("has room for as many as it says", () => {
    const game = startGame(6);
    for (const wave of range(4)) {
      const { glowsAt } = waves[wave] ?? firstWave;
      while (game.now() < glowsAt - 30) game.pass(1);
      for (const spot of game.pan.spotsAt(game.now())) {
        const crowd = range(spot.room).map((at) => {
          const angle = (2 * Math.PI * at) / spot.room;
          const reach =
            spot.room === 1 ? 0 : 0.51 / Math.sin(Math.PI / spot.room);
          return {
            x: spot.x + Math.cos(angle) * reach,
            z: spot.z + Math.sin(angle) * reach,
          };
        });
        for (const place of crowd) expect(isCool(place, [spot])).toBe(true);
      }
    }
  });

  test("is only told to the pages once it can be seen", () => {
    const game = startGame();
    while (!game.rules.isOver) {
      game.pass(1);
      const known = game.details().spots.length;
      expect(known).toBe((findWave(game.now())?.number ?? -1) + 1);
    }
  });
});

describe("whoever stands on glowing iron", () => {
  test("jumps up and gets a blister, again and again", () => {
    const game = startGame();
    game.pass(firstWave.glowsAt - 1);
    const spots = game.pan.spotsAt(game.now());
    const [spot] = spots;
    if (!spot) throw new Error("There is no cool spot");
    game.place(0, { x: spot.x, z: spot.z, y: 0 });
    const isAway = (x: number, z: number) =>
      spots.every((one) => findDistance(one, { x, z }) > 1.4);
    const hot = [
      [0, 0],
      [2, 2],
      [-2, 2],
      [2, -2],
      [-2, -2],
    ].find(([x = 0, z = 0]) => isAway(x, z)) ?? [0, 0];
    game.place(1, { x: hot[0], z: hot[1], y: 0 });
    for (const at of [2, 3]) game.place(at, { x: at, z: -3, y: 6 });
    game.pass(1);
    expect(isGlowing(game.now())).toBe(true);
    expect(game.pawnOf(0).blisters).toBe(0);
    expect(game.pawnOf(1).blisters).toBe(1);
    expect(game.pawnOf(1).burntAt).toBe(game.now());
    game.pass(5);
    expect(game.pawnOf(1).y).toBeGreaterThan(0.5);
    game.pass(fryingPan.glowSteps);
    expect(game.pawnOf(1).blisters).toBeGreaterThan(1);
    expect(game.pawnOf(1).blisters).toBeLessThan(4);
  });

  test("saves a blister with a jump at the right moment", () => {
    const burn = (jumps: boolean) => {
      const game = startGame(2, 3);
      game.pass(firstWave.glowsAt - 1);
      const { x = 0, z = 0 } = game.pan.spotsAt(game.now())[0] ?? {};
      // On the other side of the pan, where it is hot for sure.
      const away = Math.hypot(x, z) || 1;
      game.place(0, { x: (-x / away) * 2.6, z: (-z / away) * 2.6, y: 0 });
      game.pass(fryingPan.glowSteps, [{ jump: jumps }]);
      return game.pawnOf(0).blisters ?? 0;
    };
    expect(burn(true)).toBeLessThan(burn(false));
    expect(burn(true)).toBeGreaterThan(0);
  });
});

test("the pan tilts, so nobody can just stand there", () => {
  const game = startGame();
  game.pass(firstWave.from + fryingPan.tiltSteps);
  game.place(0, { x: 0, z: 0, y: 0 });
  for (const at of [1, 2, 3]) game.place(at, { x: at, z: -3, y: 8 });
  const slide = game.pan.slideAt(game.now());
  game.pass(30);
  const { x, z } = game.pawnOf(0);
  expect(Math.sign(x)).toBe(Math.sign(slide.x));
  expect(Math.hypot(x, z)).toBeGreaterThan(0.3);
  // Slower than a walk, even in the end.
  expect(fryingPan.lastSlide).toBeLessThan(walkSpeed / 4);
});

test("pages guess the way of their own pawn, even over a bad connection", () => {
  const server = createFryingPanRules({
    figureCount: 3,
    random: createRandom(4),
  });
  const world = new World({
    starts: [...server.pawns],
    conditions: badConnection,
    readInput: createWanderers(3),
    arena: {
      server: server.step,
      page: () => {
        const pan = new Pan(server.details as FryingPanDetails);
        return (pawns, inputs, step) => {
          pan.details = server.details as FryingPanDetails;
          return pan.move(pawns, inputs, step);
        };
      },
    },
  });
  const corrections: number[] = [];
  world.onCorrection = (_, meters) => corrections.push(meters);
  world.run(8000);
  const large = corrections.filter((meters) => meters > 0.3);
  expect(large.length / corrections.length).toBeLessThan(0.08);
});
