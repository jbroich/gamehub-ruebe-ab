import { describe, expect, test } from "vitest";
import {
  createPawn,
  idle,
  walkSpeed,
  type Arena,
  type Pawn,
} from "../src/shared/movement.ts";
import {
  badConnection,
  createWanderers,
  World,
  type Conditions,
} from "./network.ts";

const court: Arena = { halfWidth: 7, halfDepth: 4, edge: "WALL" };
const field: Arena = { halfWidth: 200, halfDepth: 200, edge: "WALL" };
const four = [
  { x: -3, z: -1.5 },
  { x: 3, z: 1.5 },
  { x: 3, z: -1.5 },
  { x: -3, z: 1.5 },
];
const six = [...four, { x: 0, z: -3 }, { x: 0, z: 3 }];
const steadyConnection: Conditions = {
  delayMs: 100,
  jitterMs: 0,
  slowShare: 0,
  slowMs: 0,
};
/** Until a page knows how slow its connection is. */
const settlingMs = 3000;

function distanceOf(one: Pawn, other: Pawn): number {
  return Math.hypot(one.x - other.x, one.y - other.y, one.z - other.z);
}

function percentile(values: number[], share: number): number {
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[Math.floor(share * (sorted.length - 1))] ?? 0;
}

/** Collects how far every visible pawn moves from one frame to the next. */
function watchFrames(world: World) {
  const own: number[] = [];
  const others: number[] = [];
  const previous = world.pages.map(() => [] as Pawn[]);
  world.onFrame = (player) => {
    const shown = world.shownBy(player);
    previous[player]?.forEach((before, index) => {
      const after = shown[index];
      if (!after) return;
      (index === player ? own : others).push(distanceOf(before, after));
    });
    previous[player] = shown;
  };
  return { own, others };
}

function watchCorrections(world: World): number[] {
  const corrections: number[] = [];
  world.onCorrection = (_, meters) => corrections.push(meters);
  return corrections;
}

describe("with 100 ms delay, jitter and late messages", () => {
  test.each([
    { seed: 1, starts: four },
    { seed: 2, starts: four },
    { seed: 3, starts: six },
    { seed: 4, starts: six },
  ])(
    "every page ends up with the same picture as the server ($seed)",
    ({ seed, starts }) => {
      const readInput = createWanderers(seed, { shoveShare: 0.3 });
      const world = new World({
        starts,
        arena: court,
        conditions: badConnection,
        seed,
        readInput,
      });
      world.run(15_000);
      expect(world.room.pawns).not.toEqual(world.shownBy(0));
      world.readInput = () => idle;
      world.run(3000);
      for (const player of world.pages.keys()) {
        expect(world.shownBy(player)).toEqual(world.room.pawns);
      }
    },
  );

  test("whoever runs alone is hardly ever corrected", () => {
    const world = new World({
      starts: [{ x: 0, z: 0 }],
      arena: field,
      conditions: badConnection,
      readInput: createWanderers(1),
    });
    world.run(settlingMs);
    const corrections = watchCorrections(world);
    const frames = watchFrames(world);
    world.run(60_000);
    expect(percentile(corrections, 0.98)).toBe(0);
    // Walking and jumping alone are up to 0.17 m per frame.
    expect(Math.max(...frames.own)).toBeLessThan(0.2);
  });

  test("bumping into others causes small corrections, and nobody jumps", () => {
    const world = new World({
      starts: four,
      arena: court,
      conditions: badConnection,
      readInput: createWanderers(1),
    });
    world.run(settlingMs);
    const corrections = watchCorrections(world);
    const frames = watchFrames(world);
    world.run(60_000);
    expect(percentile(corrections, 0.95)).toBeLessThan(0.15);
    expect(percentile(corrections, 0.99)).toBeLessThan(0.4);
    // Per frame, a pawn that walks and jumps moves up to 0.17 m anyway.
    expect(Math.max(...frames.own)).toBeLessThan(0.3);
    expect(Math.max(...frames.others)).toBeLessThan(0.3);
  });

  test("whoever is corrected in the air does not land below the ground", () => {
    const world = new World({
      starts: four,
      arena: court,
      conditions: badConnection,
      readInput: createWanderers(1, { shoveShare: 0.3, jumpShare: 0.5 }),
    });
    let lowest = 0;
    world.onFrame = (player) => {
      const own = world.shownBy(player)[player];
      lowest = Math.min(lowest, own?.y ?? 0);
    };
    world.run(30_000);
    expect(lowest).toBe(0);
  });

  test("shoves do not make pawns jump either", () => {
    const world = new World({
      starts: four,
      arena: court,
      conditions: badConnection,
      readInput: createWanderers(1, { shoveShare: 0.3 }),
    });
    world.run(settlingMs);
    const frames = watchFrames(world);
    world.run(60_000);
    expect(Math.max(...frames.own)).toBeLessThan(0.45);
    // Whoever flies and is corrected at the same time moves 0.37 m, or a bit
    // more if the own pawn is right in the way.
    expect(Math.max(...frames.others)).toBeLessThan(0.5);
  });
});

test("the own pawn reacts at once, for the others it happens later", () => {
  const world = new World({
    starts: four.slice(0, 2),
    arena: court,
    conditions: steadyConnection,
  });
  world.run(settlingMs);
  const [start] = world.room.pawns;
  const hasMovedFor = (player: number) =>
    (world.shownBy(player)[0]?.x ?? 0) > (start?.x ?? 0);
  const msUntil = (isDone: () => boolean) => {
    const from = world.now;
    while (!isDone() && world.now < from + 2000) world.run(1);
    return world.now - from;
  };
  world.readInput = (player) => (player === 0 ? { ...idle, x: 1 } : idle);
  // At most one step and one frame.
  expect(msUntil(() => hasMovedFor(0))).toBeLessThanOrEqual(51);
  // On the way to the server, back, and through the smoothing.
  expect(msUntil(() => hasMovedFor(1))).toBeLessThan(400);
});

test("a shove hits whoever is visibly in reach", () => {
  const world = new World({
    starts: [
      { x: 0, z: 0 },
      { x: -5, z: 1.5 },
    ],
    arena: court,
    conditions: steadyConnection,
  });
  world.run(settlingMs);
  // One runs past, the other one shoves as soon as they are right in front.
  world.readInput = (player) => {
    if (player === 1) return { ...idle, x: 1 };
    const visibleX = world.shownBy(0)[1]?.x ?? -Infinity;
    return { ...idle, shove: visibleX > 0 };
  };
  const targetOf = (): Pawn | undefined => world.room.pawns[1];
  while (!targetOf()?.staggerSteps && world.now < settlingMs + 3000) {
    world.run(1);
  }
  expect(targetOf()?.staggerSteps).toBeGreaterThan(0);
  // By then, the target is already out of reach.
  const [shover, target] = world.room.pawns as [Pawn, Pawn];
  expect(distanceOf(shover, target)).toBeGreaterThan(2);
});

describe("a shove looks the same for both of them", () => {
  /** Everything each page shows, from the press of the key on. */
  function watchShove(conditions: Conditions) {
    const world = new World({
      starts: [
        { x: 0, z: 0 },
        { x: 1.5, z: 0 },
      ],
      arena: court,
      conditions,
    });
    world.run(settlingMs);
    const pages: Pawn[][][] = [[], []];
    world.onFrame = (player) => pages[player]?.push(world.shownBy(player));
    world.readInput = (player) => ({ ...idle, shove: player === 0 });
    world.run(2000);
    return { world, pages };
  }

  test("whoever shoves sees the other one stagger at once", () => {
    const { world, pages } = watchShove(steadyConnection);
    const [frames = []] = pages;
    const firstHit = frames.findIndex(([, other]) => other?.staggerSteps);
    // At most one step and one frame, although the server is 100 ms away.
    expect(firstHit).toBeLessThanOrEqual(3);
    // From then on, the other one flies away and never comes back.
    const places = frames.slice(firstHit).map(([, other]) => other?.x ?? 0);
    places.forEach((x, index) => {
      expect(x).toBeGreaterThanOrEqual((places[index - 1] ?? 0) - 0.001);
      expect(x - (places[index - 1] ?? x)).toBeLessThan(0.4);
    });
    const staggers = frames.filter(
      ([, other], index) =>
        (other?.staggerSteps ?? 0) >
        (frames[index - 1]?.[1]?.staggerSteps ?? 0),
    );
    expect(staggers).toHaveLength(1);
    expect(world.shownBy(0)).toEqual(world.room.pawns);
  });

  test("whoever is shoved sees by whom at the same moment", () => {
    const { pages } = watchShove(steadyConnection);
    const hit = pages[1]?.find(([, own]) => own?.staggerSteps);
    expect(hit?.[1]?.shovedBy).toBe(0);
    expect(hit?.[0]?.shoveCoolDownSteps).toBeGreaterThan(0);
  });
});

test("a clock that runs too fast or too slow is no advantage", () => {
  const world = new World({
    starts: [
      { x: 0, z: 0 },
      { x: 0, z: 10 },
      { x: 0, z: 20 },
      { x: 0, z: 30 },
    ],
    arena: field,
    conditions: badConnection,
    clockSpeeds: [1, 1.05, 0.95, 3],
  });
  world.run(settlingMs);
  world.readInput = () => ({ ...idle, x: 1 });
  world.run(20_000);
  const [honest, fast, slow, cheating] = world.room.pawns.map(({ x }) => x);
  expect(honest).toBeGreaterThan(19 * walkSpeed);
  for (const other of [fast, slow, cheating]) {
    expect(other).toBeLessThan((honest ?? 0) + walkSpeed / 2);
  }
  // Clocks of real devices differ far less, and must not cost anything.
  for (const other of [fast, slow]) {
    expect(other).toBeGreaterThan((honest ?? 0) - walkSpeed / 2);
  }
});

describe("coming back", () => {
  function startRunning() {
    const world = new World({
      starts: four.slice(0, 2),
      arena: court,
      conditions: badConnection,
      readInput: createWanderers(4),
    });
    world.run(5000);
    return world;
  }

  test("a reloaded page finds its pawn where it is", () => {
    const world = startRunning();
    const start = createPawn(-3, -1.5);
    world.readInput = () => idle;
    world.run(1000);
    world.reload(0);
    expect(world.shownBy(0)).toEqual([]);
    world.run(1000);
    expect(world.shownBy(0)).toEqual(world.room.pawns);
    expect(world.room.pawns[0]).not.toEqual(start);
    world.readInput = (player) => (player === 0 ? { ...idle, z: 1 } : idle);
    const before = world.room.pawns[0]?.z ?? 0;
    world.run(1000);
    expect(world.room.pawns[0]?.z).toBeGreaterThan(before);
  });

  test("a page from the background goes on without delay", () => {
    const world = startRunning();
    world.pause(0, 5000);
    world.run(2000);
    // Nobody steers it in the meantime.
    expect(world.room.pawns[0]).toMatchObject({ velocityX: 0, velocityZ: 0 });
    world.run(4000);
    const corrections = watchCorrections(world);
    world.run(5000);
    expect(percentile(corrections, 0.95)).toBeLessThan(0.2);
    world.readInput = () => idle;
    world.run(3000);
    expect(world.shownBy(0)).toEqual(world.room.pawns);
  });
});
