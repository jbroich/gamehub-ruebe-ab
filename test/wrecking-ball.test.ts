import { describe, expect, test } from "vitest";
import {
  Ball,
  createWreckingBallRules,
  findClearStep,
  findFactor,
  findSwing,
  isInLane,
  laneHalfWidth,
  lastStep,
  swings,
  wreckingBall,
  type WreckingBallDetails,
} from "../src/shared/minigames/wrecking-ball.ts";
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

function startGame(figureCount = 4, seed = 1) {
  const rules = createWreckingBallRules({
    figureCount,
    random: createRandom(seed),
  });
  const { ball } = rules;
  let pawns = rules.pawns;
  let step = 0;
  return {
    rules,
    ball,
    details: () => rules.details as WreckingBallDetails,
    now: () => step,
    pawnOf: (position: number) => pawns[position] as Pawn,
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
  };
}

/** A place in the lane of the first swing, seen from the ball. */
function findPlace(ball: Ball, along: number, aside: number) {
  const lane = ball.findLane(swings[0] as (typeof swings)[number]);
  if (!lane) throw new Error("Nobody sees the shadow");
  const { from, to } = lane;
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  const way = { x: (to.x - from.x) / length, z: (to.z - from.z) / length };
  return {
    x: from.x + way.x * along + way.z * aside,
    z: from.z + way.z * along - way.x * aside,
  };
}
const still = { velocityX: 0, velocityY: 0, velocityZ: 0, y: 0 };

describe("the ball", () => {
  test("swings from side to side without ever jumping", () => {
    const game = startGame();
    let before = game.ball.placeAt(0);
    let steps = 0;
    while (!game.rules.isOver) {
      game.pass(1);
      const place = game.ball.placeAt(game.now());
      const way = Math.hypot(place.x - before.x, place.z - before.z);
      expect(way).toBeLessThan(0.8);
      expect(place.y - wreckingBall.ballRadius).toBeGreaterThan(0);
      before = place;
      steps++;
    }
    expect(steps / stepsPerSecond).toBeGreaterThan(30);
    expect(steps / stepsPerSecond).toBeLessThan(38);
    expect(steps).toBeLessThanOrEqual(lastStep);
  });

  test("gets faster and faster", () => {
    const lengths = swings.map(({ from, to }) => to - from);
    expect(lengths[0]).toBe(wreckingBall.firstSwingSteps);
    expect(lengths.at(-1)).toBeLessThan(0.6 * (lengths[0] ?? 0));
    lengths.slice(1).forEach((length, index) => {
      expect(length).toBeLessThanOrEqual(lengths[index] ?? 0);
    });
  });

  test("casts its shadow long enough before it arrives, and never earlier", () => {
    const game = startGame();
    let known = game.details().turns.length;
    while (!game.rules.isOver) {
      game.pass(1);
      const { turns } = game.details();
      if (turns.length > known) {
        const swing = findSwing(game.now());
        expect(game.now()).toBe(findClearStep(swing));
        const next = swings[swing.number + 1];
        if (!next) continue;
        // When the ball is above the closest edge of the roof.
        let arrival = next.from;
        while (
          Math.abs(game.ball.placeAt(arrival).x) >
          game.ball.halfWidth + wreckingBall.ballRadius
        ) {
          arrival++;
        }
        const seconds = (arrival - game.now()) / stepsPerSecond;
        // From the middle of the shadow, it takes this long to get out.
        const escape = laneHalfWidth / walkSpeed;
        expect(seconds).toBeGreaterThan(escape + 0.4);
      }
      known = turns.length;
    }
  });

  test("hits whoever stands in its way, wherever that is", () => {
    for (const along of [6, 8, 10, 13]) {
      const game = startGame();
      for (const at of [1, 2, 3]) {
        game.place(at, { ...findPlace(game.ball, 10, 9), z: 2.3, ...still });
      }
      const place = findPlace(game.ball, along, 0.4);
      if (Math.abs(place.x) > game.ball.halfWidth - bodyRadius) continue;
      game.place(0, { ...place, ...still });
      while (!hasFallen(game.pawnOf(0))) {
        game.pass(1);
        expect(game.now(), String(along)).toBeLessThan(
          wreckingBall.firstSwingSteps,
        );
      }
    }
  });

  test("misses whoever stands next to its shadow", () => {
    const game = startGame(2);
    const inside = findPlace(game.ball, 10, laneHalfWidth - 0.1);
    const outside = findPlace(game.ball, 10, laneHalfWidth + 0.1);
    game.place(0, { ...inside, ...still });
    game.place(1, { ...outside, x: outside.x + 3, ...still });
    const lane = game.ball.findLane(findSwing(0));
    expect(lane && isInLane(inside, lane)).toBe(true);
    expect(lane && isInLane(outside, lane)).toBe(false);
    game.pass(findClearStep(findSwing(0)));
    expect(hasFallen(game.pawnOf(0))).toBe(true);
  });
});

/** Everybody away from the shadow and from each other. */
function clearTheWay(game: ReturnType<typeof startGame>) {
  game.ball.details = { ...game.details(), turns: [1, 1] };
  for (const at of range(4)) game.place(at, { x: at * 1.6 - 2.4, z: -2.3 });
}

describe("the pay packet", () => {
  test("always lands in the shadow, on the roof, and early enough", () => {
    for (const figureCount of [2, 4, 6]) {
      for (const seed of range(5)) {
        const game = startGame(figureCount, seed + 1);
        const seen = new Set<number>();
        while (!game.rules.isOver) {
          const { packet } = game.details();
          if (packet && !seen.has(packet.swing)) {
            seen.add(packet.swing);
            const swing = swings[packet.swing] as (typeof swings)[number];
            const lane = game.ball.findLane(swing);
            const { halfWidth } = game.ball;
            expect(lane && isInLane(packet, lane)).toBe(true);
            expect(Math.abs(packet.x)).toBeLessThan(halfWidth - bodyRadius);
            expect(Math.abs(packet.z)).toBeLessThan(
              wreckingBall.roofHalfDepth - bodyRadius,
            );
            // Enough time to grab it and to get out, but not much more.
            const seconds =
              (packet.smashedAt - packet.landsAt) / stepsPerSecond;
            expect(seconds).toBeGreaterThan(laneHalfWidth / walkSpeed + 0.4);
            expect(seconds).toBeLessThan(1.3);
            expect(packet.landsAt).toBeGreaterThan(game.now());
          }
          game.pass(1);
        }
        expect(seen.size).toBe(wreckingBall.swingCount);
      }
    }
  });

  test("belongs to whoever is the closest when it lands", () => {
    const game = startGame();
    clearTheWay(game);
    const { packet } = game.details();
    if (!packet) throw new Error("There is no packet");
    while (game.now() < packet.landsAt - 1) game.pass(1);
    game.place(0, { x: packet.x + 0.7, z: packet.z, ...still });
    game.place(1, { x: packet.x - 0.4, z: packet.z, ...still });
    expect(game.details().points).toEqual([0, 0, 0, 0]);
    game.pass(1);
    expect(game.details().packet?.taken).toEqual({
      by: 1,
      step: packet.landsAt,
    });
    expect(game.details().points).toEqual([0, 1, 0, 0]);
  });

  test("is no use to anybody who has just been shoved", () => {
    const game = startGame();
    clearTheWay(game);
    const { packet } = game.details();
    if (!packet) throw new Error("There is no packet");
    while (game.now() < packet.landsAt - 1) game.pass(1);
    game.place(1, { x: packet.x, z: packet.z, ...still, staggerSteps: 9 });
    game.pass(3);
    expect(game.details().packet?.taken).toBeUndefined();
  });
});

describe("a shove in front of the ball", () => {
  /** Lets the first one shove the second one into the middle of the shadow. */
  function shoveIn(stepsBefore: number) {
    const game = startGame();
    clearTheWay(game);
    // Nothing else may bring a point here.
    const { packet: _, ...others } = game.details();
    game.ball.details = others;
    const swing = findSwing(0);
    const place = findPlace(game.ball, 10, 0);
    const arrival = game.ball.findArrival(swing, place);
    while (game.now() < arrival - stepsBefore) game.pass(1);
    const edge = findPlace(game.ball, 10, laneHalfWidth + 0.1);
    game.place(1, { ...edge, ...still });
    game.place(0, {
      x: edge.x,
      z: edge.z - 1.1,
      ...still,
      facingX: 0,
      facingZ: 1,
    });
    game.pass(1, [{ shove: true }]);
    while (!hasFallen(game.pawnOf(1)) && game.now() < swing.to) game.pass(1);
    return game;
  }

  test("is worth more than the packet, for whoever shoved", () => {
    const game = shoveIn(12);
    expect(hasFallen(game.pawnOf(1))).toBe(true);
    expect(hasFallen(game.pawnOf(0))).toBe(false);
    expect(game.details().lastHit).toMatchObject({ position: 1, by: 0 });
    expect(game.details().points).toEqual([wreckingBall.shoveWorth, 0, 0, 0]);
    expect(wreckingBall.shoveWorth).toBeGreaterThan(wreckingBall.packetWorth);
  });

  test("is worth nothing if somebody just runs into the ball", () => {
    const game = startGame();
    clearTheWay(game);
    const { packet: _, ...others } = game.details();
    game.ball.details = others;
    game.place(1, { ...findPlace(game.ball, 10, 0), ...still });
    while (!hasFallen(game.pawnOf(1))) game.pass(1);
    expect(game.details().lastHit?.by).toBeUndefined();
    expect(game.details().points).toEqual([0, 0, 0, 0]);
  });
});

test("everything counts double in the end", () => {
  const factors = swings.map(({ number }) => findFactor(number));
  expect(factors[0]).toBe(1);
  expect(factors.at(-1)).toBe(2);
  // Enough of them to catch up, and not so many that the rest is a warm-up.
  const doubles = factors.filter((factor) => factor === 2).length;
  expect(doubles).toBeGreaterThan(2);
  expect(doubles).toBeLessThan(swings.length / 2);
});

describe("whoever gets hit", () => {
  test("pays a point and is back before long, away from the next shadow", () => {
    for (const seed of range(8)) {
      const game = startGame(4, seed + 1);
      game.place(0, { ...findPlace(game.ball, 10, 0.2), ...still });
      while (!hasFallen(game.pawnOf(0))) game.pass(1);
      const hitAt = game.now();
      expect(game.details().points[0]).toBe(0);
      while (hasFallen(game.pawnOf(0))) game.pass(1);
      expect(game.now() - hitAt).toBeLessThan(1.6 * stepsPerSecond);
      const { x, z } = game.pawnOf(0);
      expect(Math.abs(x)).toBeLessThan(game.ball.halfWidth);
      expect(z).toBeLessThan(0);
    }
  });

  test("never owes anybody a point", () => {
    const game = startGame();
    game.pass(lastStep);
    for (const count of game.details().points) {
      expect(count).toBeGreaterThanOrEqual(0);
    }
  });
});

test.each([2, 3, 4, 5, 6])(
  "%i figures have room, and all get a place",
  (count) => {
    const game = startGame(count);
    for (const { x, z } of game.rules.pawns) {
      expect(Math.abs(x)).toBeLessThan(game.ball.halfWidth - bodyRadius);
      expect(Math.abs(z)).toBeLessThan(wreckingBall.roofHalfDepth - bodyRadius);
    }
    game.pass(lastStep);
    expect(game.rules.isOver).toBe(true);
    expect(game.rules.rank().flat().toSorted()).toEqual(range(count));
  },
);

test("pages guess the way of their own pawn, even over a bad connection", () => {
  const server = createWreckingBallRules({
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
        const ball = new Ball(server.details as WreckingBallDetails);
        return (pawns, inputs, step) => {
          ball.details = server.details as WreckingBallDetails;
          return ball.move(pawns, inputs, step);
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
