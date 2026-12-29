import { describe, expect, test } from "vitest";
import { packPawn, unpackPawn } from "../src/shared/messages.ts";
import {
  bodyRadius,
  createPawn,
  hasFallen,
  idle,
  movePawns,
  shoveCoolDown,
  stepsPerSecond,
  walkSpeed,
  type Arena,
  type Input,
  type Obstacle,
  type Pawn,
} from "../src/shared/movement.ts";
import { createRandom, createWanderers } from "./network.ts";

const plane: Arena = { halfWidth: 50, halfDepth: 50, edge: "WALL" };
const right: Input = { ...idle, x: 1 };
const shove: Input = { ...idle, shove: true };
const jump: Input = { ...idle, jump: true };

/** Everybody does the same during all steps. Returns every step. */
function run(
  pawns: Pawn[],
  inputs: Input[],
  steps: number,
  arena = plane,
): Pawn[][] {
  const states: Pawn[][] = [];
  let current = pawns;
  for (let step = 0; step < steps; step++) {
    current = movePawns(current, inputs, arena);
    states.push(current);
  }
  return states;
}

function lastOf(states: Pawn[][]): Pawn[] {
  return states.at(-1) ?? [];
}

describe("walking", () => {
  test("starts and stops within a moment", () => {
    const walking = run([createPawn(0, 0)], [right], stepsPerSecond);
    expect(walking[5]?.[0]?.velocityX).toBe(walkSpeed);
    const stopping = run(lastOf(walking), [idle], 6);
    expect(lastOf(stopping)[0]).toMatchObject({ velocityX: 0, facingX: 1 });
  });

  test("is not faster diagonally", () => {
    const [pawn] = lastOf(run([createPawn(0, 0)], [{ ...right, z: 1 }], 30));
    expect(Math.hypot(pawn?.velocityX ?? 0, pawn?.velocityZ ?? 0)).toBeCloseTo(
      walkSpeed,
      2,
    );
  });

  test("pushes others along slowly", () => {
    const pawns = [createPawn(0, 0), createPawn(1.5, 0)];
    const [walker, other] = lastOf(run(pawns, [right, idle], 30));
    expect(other?.x).toBeGreaterThan(2);
    expect(walker?.velocityX).toBeLessThan(walkSpeed);
  });
});

test("a jump goes up and comes down again", () => {
  const start = movePawns([createPawn(0, 0)], [jump], plane);
  const states = run(start, [idle], 20);
  const heights = states.map(([pawn]) => pawn?.y ?? 0);
  expect(Math.max(...heights)).toBeGreaterThan(1);
  expect(lastOf(states)[0]).toMatchObject({ y: 0, velocityY: 0 });
});

describe("shoving", () => {
  const facingRight = { ...createPawn(0, 0), facingX: 1, facingZ: 0 };

  test("pushes away who is in front, and nobody else", () => {
    const pawns = [
      facingRight,
      createPawn(1.4, 0),
      createPawn(-1.4, 0),
      createPawn(4, 0),
    ];
    const shoved = movePawns(pawns, [shove], plane);
    expect(shoved.map((pawn) => pawn.staggerSteps > 0)).toEqual([
      false,
      true,
      false,
      false,
    ]);
    const [, target] = lastOf(run(shoved, [], 30));
    expect(target?.x).toBeGreaterThan(3);
    expect(target).toMatchObject({ velocityX: 0, staggerSteps: 0 });
  });

  test("whoever staggers has no control", () => {
    const shoved = movePawns([facingRight, createPawn(1.4, 0)], [shove], plane);
    const away = { x: 0, z: -1, jump: true, shove: true };
    const [, target] = lastOf(run(shoved, [idle, away], 5));
    expect(target).toMatchObject({ y: 0, z: 0, shoveCoolDownSteps: 0 });
  });

  test("shows a hit by a short stop of both", () => {
    const running = { ...facingRight, velocityX: walkSpeed };
    const pawns = [running, createPawn(1.4, 0)];
    const states = [
      movePawns(pawns, [{ ...right, shove: true }], plane),
      ...run(movePawns(pawns, [{ ...right, shove: true }], plane), [right], 4),
    ];
    const places = (index: number) => states.map((state) => state[index]?.x);
    const [, target] = states[0] ?? [];
    expect(target).toMatchObject({ x: 1.4, shovedBy: 0 });
    expect(places(0).slice(0, 3)).toEqual(Array(3).fill(places(0)[0]));
    expect(places(1).slice(0, 3)).toEqual([1.4, 1.4, 1.4]);
    expect(places(1)[3]).toBeGreaterThan(1.6);
  });

  /** In which steps somebody shoves who presses the key in these ones. */
  function findShoves(pawn: Pawn, pressed: (step: number) => boolean) {
    const shoves: number[] = [];
    let pawns = [pawn];
    for (let step = 1; step <= 100; step++) {
      pawns = movePawns(pawns, [{ ...idle, shove: pressed(step) }], plane);
      if (pawns[0]?.shoveCoolDownSteps === shoveCoolDown) shoves.push(step);
    }
    return shoves;
  }

  test("needs a break and a new press", () => {
    const second = shoveCoolDown + 2;
    expect(findShoves(facingRight, () => true)).toEqual([1]);
    const isPressed = (step: number) => step === 1 || step >= second;
    expect(findShoves(facingRight, isPressed)).toEqual([1, second]);
  });

  test("remembers a press that comes a bit too early", () => {
    const ready = shoveCoolDown + 2;
    for (const [early, isKept] of [
      [1, true],
      [7, true],
      [9, false],
    ] as const) {
      const isPressed = (step: number) => step === 1 || step === ready - early;
      const shoves = isKept ? [1, ready] : [1];
      expect(findShoves(facingRight, isPressed)).toEqual(shoves);
    }
    // It does not matter whether the key is still down by then.
    const isHeld = (step: number) => step === 1 || step >= ready - 5;
    expect(findShoves(facingRight, isHeld)).toEqual([1, ready]);
  });

  test("remembers a press at the end of a stagger", () => {
    const staggering = { ...facingRight, staggerSteps: 6 };
    expect(findShoves(staggering, (step) => step === 2)).toEqual([7]);
  });

  test("notices a new press among inputs that arrive late", () => {
    const pawn = { ...facingRight, isShoveDown: true as const };
    const missed = [idle];
    const [again] = movePawns([pawn], [{ ...shove, missed }], plane);
    const [held] = movePawns([pawn], [shove], plane);
    expect(again?.shoveCoolDownSteps).toBe(shoveCoolDown);
    expect(held?.shoveCoolDownSteps).toBe(1);
  });

  test("turns to somebody at the side if nobody is in front", () => {
    const beside = { x: 0.6, z: 1.2 };
    const behind = { x: -0.9, z: -0.9 };
    const isHit = (places: { x: number; z: number }[], input: Input) =>
      movePawns(
        [facingRight, ...places.map(({ x, z }) => createPawn(x, z))],
        [input],
        plane,
      )
        .slice(1)
        .map(({ staggerSteps }) => staggerSteps > 0);
    const running = { ...right, shove: true };
    expect(isHit([beside], running)).toEqual([true]);
    expect(isHit([beside, { x: 1.7, z: 0 }], running)).toEqual([false, true]);
    // Whoever runs away does not hit somebody behind their back.
    expect(isHit([behind], running)).toEqual([false]);
    expect(isHit([behind], shove)).toEqual([true]);
  });

  test("hits whoever runs into it a moment later", () => {
    const left = { ...idle, x: -1 };
    const staggers = (x: number) => {
      const runner = { ...createPawn(x, 0), velocityX: -walkSpeed };
      const states = run([facingRight, runner], [shove, left], 8);
      return states.some(([, target]) => target?.shovedBy === 0);
    };
    expect(staggers(2.4)).toBe(true);
    expect(staggers(2.8)).toBe(false);
  });

  test("two at once do not send anybody much further than one", () => {
    const target = createPawn(1.4, 0);
    const flightWith = (...lanes: number[]) => {
      const shovers = lanes.map((z) => ({ ...facingRight, z }));
      const inputs = lanes.map(() => shove);
      const shoved = movePawns([...shovers, target], inputs, plane);
      return lastOf(run(shoved, [], 40)).at(-1)?.x ?? 0;
    };
    const alone = flightWith(0);
    expect(alone).toBeGreaterThan(3.5);
    expect(flightWith(-0.5, 0.5)).toBeLessThan(alone + 0.3);
  });

  test("whoever was shoved stands firm for a moment", () => {
    /** How far the second of two shoves sends somebody, so many steps later. */
    const flightAfter = (steps: number, arena = plane) => {
      const pawns = [facingRight, createPawn(1.4, 0)];
      const waiting = lastOf(run(movePawns(pawns, [shove], arena), [], steps));
      const victim = waiting[1] as Pawn;
      const again = { ...facingRight, x: victim.x - 1.4 };
      const shoved = movePawns([again, victim], [shove], arena);
      return (lastOf(run(shoved, [], 40))[1]?.x ?? 0) - victim.x;
    };
    const usual = flightAfter(60);
    expect(usual).toBeGreaterThan(2);
    expect(flightAfter(24)).toBeLessThan(usual / 3);
    // Still, everybody sees that there was a shove.
    expect(flightAfter(24)).toBeGreaterThan(0.2);
    expect(flightAfter(36)).toBeCloseTo(usual, 1);
    expect(flightAfter(24, { ...plane, isRough: true })).toBeCloseTo(usual, 1);
  });

  test("nobody can be hit again while they still fly", () => {
    const pawns = [facingRight, createPawn(1.4, 0), createPawn(1.4, 1.5)];
    const upwards = { ...shove, z: -1 };
    const [, first] = movePawns(pawns, [shove], plane);
    const shoved = movePawns(pawns, [shove], plane);
    const [, second] = movePawns(shoved, [idle, idle, upwards], plane);
    expect(first?.shovedBy).toBe(0);
    expect(second?.shovedBy).toBe(0);
    expect(second?.velocityZ).toBe(0);
  });

  test("misses whoever jumps", () => {
    const pawns = [facingRight, { ...createPawn(1.4, 0), y: 1, velocityY: 1 }];
    const [, target] = movePawns(pawns, [shove], plane);
    expect(target?.staggerSteps).toBe(0);
  });

  test("is fair if both do it at the same time", () => {
    const facingLeft = { ...createPawn(1.4, 0), facingX: -1, facingZ: 0 };
    const [left, other] = lastOf(
      run(movePawns([facingRight, facingLeft], [shove, shove], plane), [], 30),
    );
    expect(left?.x).toBeLessThan(-1);
    expect((left?.x ?? 0) + (other?.x ?? 0)).toBeCloseTo(1.4, 2);
  });

  test("counts who the player saw", () => {
    const pawns = [facingRight, createPawn(4, 0)];
    const seenPawns = [facingRight, createPawn(1.4, 0)];
    const [, target] = movePawns(pawns, [{ ...shove, seenPawns }], plane);
    expect(target?.velocityX).toBeGreaterThan(walkSpeed);
  });
});

describe("the borders", () => {
  const narrow = { halfWidth: 3, halfDepth: 2 };
  const crowd = [
    createPawn(-1, -1),
    createPawn(1, -1),
    createPawn(-1, 1),
    createPawn(1, 1),
  ];

  test("nobody overlaps or gets through a wall, not even in a crowd", () => {
    const readInput = createWanderers(1, { shoveShare: 0.3 });
    const arena: Arena = { ...narrow, edge: "WALL" };
    let pawns = crowd;
    let largestOverlap = 0;
    for (let step = 0; step < 60 * stepsPerSecond; step++) {
      const inputs = pawns.map((_, player) => readInput(player, step * 33));
      pawns = movePawns(pawns, inputs, arena);
      pawns.forEach((pawn, index) => {
        expect(Math.abs(pawn.x)).toBeLessThanOrEqual(3 - bodyRadius);
        expect(Math.abs(pawn.z)).toBeLessThanOrEqual(2 - bodyRadius);
        for (const other of pawns.slice(index + 1)) {
          const distance = Math.hypot(pawn.x - other.x, pawn.z - other.z);
          largestOverlap = Math.max(largestOverlap, 2 * bodyRadius - distance);
        }
      });
    }
    expect(largestOverlap).toBeLessThan(0.05);
  });

  test("lie around the middle of the plane, wherever that is", () => {
    const center = { x: 10, z: -4 };
    const walled: Arena = { ...narrow, center, edge: "WALL" };
    const [inside] = lastOf(run([createPawn(10, -4)], [right], 60, walled));
    expect(inside).toMatchObject({ x: 13 - bodyRadius, z: -4, velocityX: 0 });
    const open: Arena = { ...walled, edge: "DROP" };
    const beside = [createPawn(12.9, -4), createPawn(13.1, -4)];
    const [first, second] = lastOf(run(beside, [], 1, open));
    expect(first?.y).toBe(0);
    expect(second?.y).toBeLessThan(0);
  });

  test("no shove sends anybody through a thin fence", () => {
    const fence = { x: 0, z: 0, halfWidth: 0.05, halfDepth: 3, height: 3 };
    const arena: Arena = {
      halfWidth: 3,
      halfDepth: 3,
      edge: "WALL",
      obstacles: [fence],
    };
    const readInput = createWanderers(7, { shoveShare: 0.6 });
    const sides = [-1, -1, -1, 1, 1, 1];
    let pawns = sides.map((side, index) =>
      createPawn(side * 1.2, 1.5 * ((index % 3) - 1)),
    );
    for (let step = 0; step < 60 * stepsPerSecond; step++) {
      const inputs = pawns.map((_, player) => ({
        ...readInput(player, step * 33),
        // Everybody wants to the other side.
        x: -(sides[player] ?? 0),
      }));
      pawns = movePawns(pawns, inputs, arena);
      expect(pawns.map(({ x }) => Math.sign(x))).toEqual(sides);
      for (const { x } of pawns) expect(Math.abs(x)).toBeGreaterThan(0.545);
    }
  });

  test("whoever is cornered by two others can push their way out", () => {
    const arena: Arena = { ...narrow, edge: "WALL" };
    const cornered = createPawn(-2.5, -1.5);
    const guards = [createPawn(-1.5, -1.5), createPawn(-2.5, -0.5)];
    const states = run([cornered, ...guards], [{ ...right, z: 1 }], 45, arena);
    const [escaped] = lastOf(states);
    expect(escaped?.x).toBeGreaterThan(-1.2);
    expect(escaped?.z).toBeGreaterThan(-0.2);
  });

  test("nobody holds their ground better because they come first", () => {
    const random = createRandom(5);
    const stepsInTheMiddle = [0, 0, 0, 0, 0, 0];
    for (let round = 0; round < 100; round++) {
      const turn = random() * 2 * Math.PI;
      let pawns = stepsInTheMiddle.map((_, position) => {
        const angle = turn + (position * Math.PI) / 3;
        const distance = 2.7 + random() * 0.6;
        return createPawn(
          distance * Math.cos(angle),
          distance * Math.sin(angle),
        );
      });
      const distanceOf = ({ x, z }: Pawn) => Math.hypot(x, z);
      for (let step = 0; step < 100; step++) {
        const inputs = pawns.map((pawn) => ({
          ...idle,
          x: Math.round(-pawn.x / distanceOf(pawn)),
          z: Math.round(-pawn.z / distanceOf(pawn)),
        }));
        pawns = movePawns(pawns, inputs, plane);
        const distances = pawns.map(distanceOf);
        const closest = distances.indexOf(Math.min(...distances));
        stepsInTheMiddle[closest] = (stepsInTheMiddle[closest] ?? 0) + 1;
      }
    }
    // A sixth of 10 000 steps each. One after the other, it was 9 to 23 %.
    for (const count of stepsInTheMiddle) {
      expect(count).toBeGreaterThan(1300);
      expect(count).toBeLessThan(2050);
    }
  });

  test("without a wall, pawns fall off and do not come back", () => {
    const arena: Arena = { ...narrow, edge: "DROP" };
    const falling = run([createPawn(2, 0)], [right], 15, arena);
    expect(lastOf(falling).every(hasFallen)).toBe(true);
    const back = { x: -1, z: 0, jump: true, shove: true };
    const [pawn] = lastOf(run(lastOf(falling), [back], 90, arena));
    expect(pawn).toMatchObject({ y: -20, velocityX: 0, velocityY: 0 });
    expect(pawn?.x).toBeGreaterThan(3);
  });
});

test("nobody hops on in the air past the edge", () => {
  const arena: Arena = { halfWidth: 1, halfDepth: 1, edge: "DROP" };
  // Every jump comes back to exactly the height of the ground.
  const hop = { ...right, jump: true };
  expect(hasFallen(lastOf(run([createPawn(0, 0)], [hop], 90, arena))[0]!)).toBe(
    true,
  );
  const stay = run([createPawn(0, 0)], [jump], 90, arena).flat();
  expect(stay.some(hasFallen)).toBe(false);
});

describe("obstacles", () => {
  const box: Obstacle = {
    x: 3,
    z: 0,
    halfWidth: 1,
    halfDepth: 1,
    height: 0.9,
  };
  const withBox: Arena = { ...plane, obstacles: [box] };
  const besideIt = createPawn(1.5, 0);

  test("stop who walks against them, and let slide along who may", () => {
    const [pawn] = lastOf(run([createPawn(0, 0)], [right], 60, withBox));
    expect(pawn).toMatchObject({ x: 1.5, y: 0, velocityX: 0 });
    const diagonally = [{ ...right, z: 1 }];
    const [sliding] = lastOf(run([besideIt], diagonally, 60, withBox));
    expect(sliding?.x).toBeGreaterThan(5);
  });

  test("can be climbed with a jump, and left on the other side", () => {
    const onTop = run([besideIt], [{ ...right, jump: true }], 13, withBox);
    expect(lastOf(onTop)[0]?.y).toBe(box.height);
    const [resting] = lastOf(run(lastOf(onTop), [idle], 30, withBox));
    expect(resting).toMatchObject({ y: box.height, velocityY: 0 });
    // From up there, another jump goes even higher.
    const [jumping] = lastOf(run([resting as Pawn], [jump], 6, withBox));
    expect(jumping?.y).toBeGreaterThan(1.5);
    const [walker] = lastOf(run([resting as Pawn], [right], 40, withBox));
    expect(walker?.y).toBe(0);
    expect(walker?.x).toBeGreaterThan(4);
  });

  test("hold off a shove", () => {
    const pawns = [{ ...createPawn(0.1, 0), facingX: 1, facingZ: 0 }, besideIt];
    const [, target] = lastOf(
      run(movePawns(pawns, [shove], withBox), [], 30, withBox),
    );
    expect(target?.x).toBe(1.5);
  });

  test("nobody gets inside, not even in a crowd", () => {
    const readInput = createWanderers(1, { shoveShare: 0.3, jumpShare: 0.3 });
    const arena: Arena = {
      halfWidth: 3,
      halfDepth: 2,
      edge: "WALL",
      obstacles: [{ ...box, x: 0, halfWidth: 0.6, halfDepth: 0.6 }],
    };
    let pawns = [createPawn(-2, 0), createPawn(2, 0), createPawn(-2, 1)];
    let climbed = 0;
    for (let step = 0; step < 60 * stepsPerSecond; step++) {
      const inputs = pawns.map((_, player) => readInput(player, step * 33));
      pawns = movePawns(pawns, inputs, arena);
      for (const { x, y, z } of pawns) {
        if (y >= box.height) climbed++;
        const beyondX = Math.max(0, Math.abs(x) - 0.6);
        const beyondZ = Math.max(0, Math.abs(z) - 0.6);
        const distance = Math.hypot(beyondX, beyondZ);
        // Everything is rounded to millimeters.
        if (y < box.height) expect(distance).toBeGreaterThan(bodyRadius - 0.01);
      }
    }
    expect(climbed).toBeGreaterThan(0);
  });
});

test("whoever fell does not come back between walls either", () => {
  const fallen = { ...createPawn(0, 0), y: -0.1 };
  expect(lastOf(run([fallen], [right], 30)).every(hasFallen)).toBe(true);
});

test("the same inputs lead to the same state, also through messages", () => {
  const arena: Arena = { halfWidth: 4, halfDepth: 3, edge: "WALL" };
  const readInput = createWanderers(2, { shoveShare: 0.3 });
  let here = [createPawn(-1, 0), createPawn(1, 0), createPawn(0, 2)];
  let there = here;
  for (let step = 0; step < 1000; step++) {
    const inputs = here.map((_, player) => readInput(player, step * 33));
    here = movePawns(here, inputs, arena);
    there = movePawns(there, inputs, arena);
    // What one side sends is all the other one needs to go on.
    const text = JSON.stringify(there.map(packPawn));
    there = (JSON.parse(text) as ReturnType<typeof packPawn>[]).map(unpackPawn);
    expect(there).toEqual(here);
  }
});
