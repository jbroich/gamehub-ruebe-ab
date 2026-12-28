import { describe, expect, test } from "vitest";
import { findDistance, middle } from "../src/shared/minigames/circle.ts";
import {
  createFryingPanRules,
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
  hasFallen,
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
    expect(lastStep / stepsPerSecond).toBeLessThan(43);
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
});

describe.each([2, 3, 4, 5, 6])("with %i figures", (figureCount) => {
  test("the cool spots are fair: not too close, not too far, not on the rim", () => {
    for (const seed of range(6)) {
      const game = startGame(figureCount, seed + 1);
      while (!game.rules.isOver) {
        // Nobody burns up there, so there are spots until the end.
        for (const at of range(figureCount)) game.place(at, { y: 9 });
        game.pass(1);
      }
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

  test("there is room for everybody at first, and always for somebody", () => {
    const countRoom = (wave: number) =>
      findRooms(figureCount, wave).reduce((sum, room) => sum + room, 0);
    expect(countRoom(0)).toBe(figureCount);
    for (const wave of range(fryingPan.waveCount).slice(1)) {
      expect(countRoom(wave)).toBeGreaterThan(0);
      expect(countRoom(wave)).toBeLessThan(figureCount);
      expect(countRoom(wave)).toBeGreaterThanOrEqual(figureCount - 2);
    }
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

/** Somewhere next to every cool spot. */
function findHotPlace(game: ReturnType<typeof startGame>) {
  const spots = game.pan.spotsAt(game.now() + 1);
  const places = [-3, -1.5, 0, 1.5, 3].flatMap((x) =>
    [-3, -1.5, 0, 1.5, 3].map((z) => ({ x, z })),
  );
  const place = places.find((one) =>
    spots.every((spot) => findDistance(spot, one) > spot.radius + 0.6),
  );
  if (!place) throw new Error("The whole pan is cool");
  return place;
}

/** Lets nobody but the first ones burn in this wave, however long that takes. */
function burnIn(
  game: ReturnType<typeof startGame>,
  number: number,
  positions: readonly number[],
) {
  const { from, glowsAt, coolsAt } = waves[number] ?? firstWave;
  while (game.now() < glowsAt - 1) game.pass(1);
  expect(game.now()).toBeGreaterThan(from);
  const { x, z } = findHotPlace(game);
  for (const at of range(game.rules.pawns.length)) {
    if (hasFallen(game.pawnOf(at))) continue;
    game.place(at, { x, z, y: positions.includes(at) ? 0 : 20 + 3 * at });
  }
  while (game.now() < coolsAt && !game.rules.isOver) game.pass(1);
}

describe("whoever stands on glowing iron", () => {
  test("jumps up, and burns once in every wave at most", () => {
    const game = startGame();
    game.pass(firstWave.glowsAt - 1);
    const [spot] = game.pan.spotsAt(game.now());
    if (!spot) throw new Error("There is no cool spot");
    game.place(0, { x: spot.x, z: spot.z, y: 0 });
    game.place(1, { ...findHotPlace(game), y: 0 });
    for (const at of [2, 3]) game.place(at, { x: at, z: -3, y: 20 });
    game.pass(1);
    expect(isGlowing(game.now())).toBe(true);
    expect(game.pawnOf(0).blisters).toBe(0);
    expect(game.pawnOf(1).blisters).toBe(1);
    expect(game.pawnOf(1).burntAt).toBe(game.now());
    const { burntAt } = game.pawnOf(1);
    let highest = 0;
    for (let step = 1; step < fryingPan.glowSteps; step++) {
      game.pass(1);
      highest = Math.max(highest, game.pawnOf(1).y);
    }
    expect(highest).toBeGreaterThan(0.5);
    // It still hops, but nobody has to fear for more than one of their lives.
    expect(game.pawnOf(1)).toMatchObject({ blisters: 1, burntAt });
  });

  test("is done after the third time, and then the last one has won", () => {
    const game = startGame(3);
    const { mostBlisters } = fryingPan;
    for (const wave of range(mostBlisters)) {
      expect(hasFallen(game.pawnOf(0))).toBe(false);
      burnIn(game, wave, [0]);
      expect(game.pawnOf(0).blisters).toBe(wave + 1);
    }
    expect(hasFallen(game.pawnOf(0))).toBe(true);
    expect(game.rules.isOver).toBe(false);
    for (const wave of range(mostBlisters)) {
      burnIn(game, mostBlisters + wave, [1]);
    }
    expect(game.rules.isOver).toBe(true);
    expect(game.rules.rank()).toEqual([[2], [1], [0]]);
  });

  test("is spared if there would be nobody left", () => {
    const game = startGame(2);
    for (const wave of range(fryingPan.mostBlisters + 1)) {
      burnIn(game, wave, [0, 1]);
    }
    expect(game.rules.isOver).toBe(false);
    for (const at of [0, 1]) {
      expect(hasFallen(game.pawnOf(at))).toBe(false);
      expect(game.pawnOf(at).blisters).toBe(fryingPan.mostBlisters - 1);
    }
  });
});

test("in hot fat, whoever shoves slides back just as well", () => {
  const game = startGame(2);
  game.place(0, { x: -0.6, z: 0, facingX: 1, facingZ: 0 });
  game.place(1, { x: 0.6, z: 0 });
  game.pass(1, [{ shove: true }]);
  game.pass(20);
  expect(game.pawnOf(0).x).toBeLessThan(-1.3);
  expect(game.pawnOf(1).x).toBeGreaterThan(1.6);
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
