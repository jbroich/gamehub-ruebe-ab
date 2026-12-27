import { createHash } from "node:crypto";
import { describe, expect, test, vi } from "vitest";
import {
  Belt,
  bladesZ,
  createShredderPawns,
  createShredderRules,
  findHalfWidth,
  frontZ,
  shredder,
  type ShredderDetails,
} from "../src/shared/minigames/shredder.ts";
import { packPawn, unpackPawn } from "../src/shared/messages.ts";
import {
  bodyRadius,
  createPawn,
  hasFallen,
  idle,
  stepsPerSecond,
  walkSpeed,
  type Input,
  type Pawn,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { badConnection, createWanderers, World } from "./network.ts";

/** Hundreds of whole games take a while on a busy computer. */
vi.setConfig({ testTimeout: 30_000 });

const forward: Input = { ...idle, z: 1 };
const longestGame = 60 * stepsPerSecond;
const seeds = Array.from({ length: 100 }, (_, seed) => seed);

function start(figureCount = 2, seed = 1) {
  return createShredderRules({ figureCount, random: createRandom(seed) });
}

/** Steps from the takeoff until a jump is as high as a crate, plus a few. */
const jumpAhead = 7;

/** Runs, and jumps in time. That is all a good player has to do. */
function runWell(belt: Belt, pawn: Pawn, step: number): Input {
  const speed = belt.speedAt(step);
  const jump = belt.itemsAt(step).some((item) => {
    const gap = item.z - item.halfDepth - pawn.z - bodyRadius;
    const rolling = item.kind === "BARREL" ? shredder.barrelSpeed - 1 : 0;
    const approach = (pawn.velocityZ + rolling * speed) / stepsPerSecond;
    const isInTheWay = Math.abs(item.x - pawn.x) < item.halfWidth + bodyRadius;
    return isInTheWay && gap > 0 && gap <= approach * jumpAhead;
  });
  return { ...forward, jump };
}

describe("the belt", () => {
  test("follows from its seed and the number of figures alone", () => {
    const stepsOf = (seed: number, figureCount: number) => {
      const belt = new Belt(seed, figureCount);
      return [0, 100, 1000, 1799].map((step) => belt.itemsAt(step));
    };
    for (const figureCount of [4, 5, 6]) {
      const steps = stepsOf(7, figureCount);
      expect(stepsOf(7, figureCount)).toEqual(steps);
      expect(stepsOf(8, figureCount)).not.toEqual(steps);
    }
    expect(stepsOf(7, 6)).not.toEqual(stepsOf(7, 4));
  });

  test("gives everybody the same room, from four figures on", () => {
    expect([2, 3, 4, 5, 6].map(findHalfWidth)).toEqual([3, 3, 3, 3.75, 4.5]);
    expect(new Belt(1, 6).halfWidth).toBe(4.5);
    expect(() => new Belt(1, 7)).toThrow(RangeError);
  });

  /**
   * What this belt is like was balanced with thousands of simulated games. If it
   * changes on purpose, they have to be simulated again.
   */
  test.each([
    [2, "37c840b43710ea480d7c2be9fc6adcfb785238a1e374294283b8b2e717fd32a1"],
    [3, "d27dadc164758092d4286b97f65f2d033815ce7ba0995c2522c7a4ff4c8ff4bf"],
    [4, "3c0a989a9038350f6cd91cda789c073420af8100954a228871ff0227e9c3739d"],
  ])("for %i figures is the one from before it could grow", (count, digest) => {
    const hash = createHash("sha256");
    for (const seed of seeds) {
      const belt = new Belt(seed, count);
      for (let step = 0; step <= longestGame; step += 10) {
        hash.update(JSON.stringify(belt.itemsAt(step)));
      }
      hash.update(JSON.stringify(createShredderPawns(seed, count)));
    }
    expect(hash.digest("hex")).toBe(digest);
  });

  test("gets faster until nobody can keep up", () => {
    const belt = new Belt(1, 4);
    let previous = 0;
    for (let second = 1; second <= 60; second++) {
      const moved =
        belt.distanceAt(second * stepsPerSecond) -
        belt.distanceAt((second - 1) * stepsPerSecond);
      expect(moved).toBeGreaterThan(previous);
      previous = moved;
    }
    expect(belt.speedAt(1)).toBeLessThan(walkSpeed / 1.5);
    expect(belt.speedAt(longestGame)).toBeGreaterThan(walkSpeed);
  });

  test.each([4, 5, 6])("always leaves one of %i lanes free", (laneCount) => {
    let mostBesides = 0;
    for (const seed of seeds) {
      const belt = new Belt(seed, laneCount);
      for (let step = 0; step < longestGame; step += 10) {
        const items = belt.itemsAt(step);
        for (const item of items) {
          const others = items.filter((other) => other !== item);
          const besides = others.filter(
            ({ z }) => Math.abs(z - item.z) < 2 * bodyRadius,
          );
          mostBesides = Math.max(mostBesides, besides.length);
          // Nothing rolls into anything, either.
          const isHit = others.some(
            (other) =>
              other.x === item.x &&
              Math.abs(other.z - item.z) < other.halfDepth + item.halfDepth,
          );
          expect(isHit).toBe(false);
        }
      }
    }
    expect(mostBesides).toBe(laneCount - 2);
  });
});

describe("a figure", () => {
  test("that stands still is pulled into the blades", () => {
    const { pawns, step } = start();
    let current = pawns;
    let steps = 0;
    while (!hasFallen(current[0] as Pawn)) {
      current = step(current, [idle, forward], ++steps);
    }
    // Enough time to find the right key.
    expect(steps).toBeGreaterThan(2.5 * stepsPerSecond);
    expect(steps).toBeLessThan(4 * stepsPerSecond);
    expect(current[0]?.z).toBe(bladesZ);
    expect(hasFallen(current[1] as Pawn)).toBe(false);
  });

  test("runs on the spot at the front and cannot jump off the belt", () => {
    const { belt } = start();
    let current = [createPawn(-1, frontZ - 0.5), createPawn(1, frontZ - 0.5)];
    for (let step = 1; step <= 20; step++) {
      current = belt.move(current, [forward, forward], step);
    }
    expect(current[0]?.z).toBe(frontZ);
    expect(current[0]?.velocityZ).toBe(belt.speedAt(20));

    // In the air, the belt pulls as well.
    const jumping = [{ ...createPawn(0, 0), y: 1 }, createPawn(2, 0)];
    const [flying, standing] = belt.move(jumping, [], 1);
    expect(flying?.y).toBeGreaterThan(0);
    expect(flying?.z).toBe(standing?.z);
  });

  test("pays a little for every jump, and a lot for jumping all the time", () => {
    const { belt } = start();
    const jump = { ...forward, jump: true };
    const inputs = (step: number) => [
      forward,
      step <= 3 ? jump : forward,
      jump,
    ];
    let current = [-2, 0, 2].map((x) => createPawn(x, -3));
    // Before the first crate is there.
    for (let step = 1; step <= 50; step++) {
      current = belt.move(current, inputs(step), step);
    }
    const [running = 0, once = 0, always = 0] = current.map(({ z }) => z);
    expect(running - once).toBeGreaterThan(0.3);
    expect(running - once).toBeLessThan(1);
    expect(running - always).toBeGreaterThan(1.5);
  });

  test("starts somewhere else than the last time", () => {
    const places = seeds.map((seed) => createShredderPawns(seed, 4)[0]?.x);
    expect(new Set(places)).toEqual(new Set([-2.25, -0.75, 0.75, 2.25]));
    const widePlaces = seeds.map((seed) => createShredderPawns(seed, 6)[0]?.x);
    expect(new Set(widePlaces)).toEqual(
      new Set([-3.75, -2.25, -0.75, 0.75, 2.25, 3.75]),
    );
    for (const figureCount of [2, 3, 4, 5, 6]) {
      const pawns = createShredderPawns(1, figureCount);
      expect(new Set(pawns.map(({ x }) => x)).size).toBe(figureCount);
    }
  });

  test("is carried off by a crate, but may stand on it", () => {
    // The first crate or barrel that comes along alone in its row.
    const belt = new Belt(1, 4);
    const [item] = belt.itemsAt(0);
    if (!item) throw new Error("The belt is empty");
    const waiting = createPawn(item.x, 0);
    const far = createPawn(-item.x, 0);
    const meet = (input: (pawn: Pawn, step: number) => Input) => {
      let pawns = [waiting, far];
      let step = 0;
      let highest = 0;
      while (++step < 5 * stepsPerSecond) {
        const [pawn] = pawns as [Pawn];
        pawns = belt.move(pawns, [input(pawn, step), forward], step);
        const isStanding = pawns[0]?.velocityY === 0;
        if (isStanding) highest = Math.max(highest, pawns[0]?.y ?? 0);
      }
      return { pawn: pawns[0], highest };
    };
    const blocked = meet(() => forward);
    const jumped = meet((pawn, step) => runWell(belt, pawn, step));
    expect(blocked.highest).toBe(0);
    expect(jumped.highest).toBeGreaterThanOrEqual(shredder.barrel.height);
    expect(jumped.pawn?.z).toBe(frontZ);
    expect(blocked.pawn?.z).toBeLessThan(frontZ);
  });
});

describe("the ranking", () => {
  test("puts whoever lasts longer first", () => {
    const { pawns, step, rank } = start(3);
    let current = pawns;
    const stopsRunning = [60, Infinity, 30];
    for (let count = 1; count < 8 * stepsPerSecond; count++) {
      const inputs = stopsRunning.map((last) =>
        count > last ? idle : forward,
      );
      current = step(current, inputs, count);
    }
    expect(rank()).toEqual([[1], [0], [2]]);
  });

  test("is shared by whoever goes out in the same step", () => {
    const rules = start(4);
    let current = rules.pawns;
    let count = 0;
    while (!rules.isOver) current = rules.step(current, [forward], ++count);
    expect(rules.rank()).toEqual([[0], [1, 2, 3]]);

    const together = start(2);
    current = together.pawns;
    count = 0;
    while (!together.isOver) current = together.step(current, [], ++count);
    expect(together.rank()).toEqual([[0, 1]]);
  });

  test("counts as it is while the game is still going on", () => {
    expect(start(3).rank()).toEqual([[0, 1, 2]]);
  });

  test("does not change anymore, because the belt runs out", () => {
    const rules = start(2);
    const { step } = rules;
    let current: readonly Pawn[] = [
      { ...createPawn(1, bladesZ + 0.5) },
      createPawn(-1, bladesZ + 0.02),
    ];
    expect(rules.details).toEqual({
      seed: expect.any(Number) as number,
      figureCount: 2,
    });
    current = step(current, [], 1);
    expect(rules.isOver).toBe(true);
    const { stopsAt } = rules.details as ShredderDetails;
    expect(stopsAt).toBe(1 + shredder.runOutSteps);
    for (let count = 2; count < 200; count++) {
      current = step(current, [], count);
      expect(hasFallen(current[0] as Pawn)).toBe(false);
    }
    expect(rules.belt.speedAt(200)).toBe(0);
    expect(rules.rank()).toEqual([[0], [1]]);
  });
});

describe("a good player", () => {
  /** The lanes of one half, for every width of the belt. */
  const lanes = [
    { figureCount: 4, places: [0.75, 2.25] },
    { figureCount: 5, places: [1.5, 3] },
    { figureCount: 6, places: [0.75, 2.25, 3.75] },
  ];

  /** Returns when the first of two good players goes out. */
  function lastWell(seed: number, figureCount: number, x: number): number {
    const belt = new Belt(seed, figureCount);
    let pawns = [
      createPawn(x, shredder.startZ),
      createPawn(-x, shredder.startZ),
    ];
    let step = 0;
    while (!pawns.some(hasFallen) && step < longestGame) {
      step++;
      const inputs = pawns.map((pawn) => runWell(belt, pawn, step));
      pawns = belt.move(pawns, inputs, step);
    }
    return step;
  }

  test.each(lanes)(
    "survives in every lane until the belt is faster ($figureCount)",
    ({ figureCount, places }) => {
      const belt = new Belt(1, figureCount);
      let keepsUp = 0;
      while (belt.speedAt(keepsUp + 1) < walkSpeed) keepsUp++;
      for (const seed of seeds) {
        for (const x of places) {
          expect(lastWell(seed, figureCount, x)).toBeGreaterThan(keepsUp);
        }
      }
    },
  );

  test("goes out in time nevertheless", () => {
    for (const seed of seeds) {
      expect(lastWell(seed, 4, 0.75)).toBeLessThan(longestGame);
      expect(lastWell(seed, 6, 0.75)).toBeLessThan(longestGame);
    }
  });
});

test.each([4, 6])("both sides come to the same result (%i)", (count) => {
  const rules = start(count, 3);
  const { seed, figureCount } = rules.details as ShredderDetails;
  const readInput = createWanderers(3, { shoveShare: 0.3, jumpShare: 0.3 });
  const belt = new Belt(seed, figureCount);
  let here = rules.pawns;
  let there = createShredderPawns(seed, figureCount);
  for (let step = 1; step <= 1000; step++) {
    const inputs = here.map((_, player) => ({
      ...readInput(player, step * 33),
      z: 1,
    }));
    here = rules.step(here, inputs, step);
    belt.stopsAt = (rules.details as ShredderDetails).stopsAt ?? Infinity;
    there = belt.move(there, inputs, step);
    const text = JSON.stringify(there.map(packPawn));
    there = (JSON.parse(text) as ReturnType<typeof packPawn>[]).map(unpackPawn);
    expect(there).toEqual(here);
  }
});

describe("with 100 ms delay, jitter and late messages", () => {
  /** Every page only knows what the view tells it, about 200 ms later. */
  function play(starts: { x: number; z: number }[]) {
    const rules = start(starts.length, 5);
    const { seed, figureCount } = rules.details as ShredderDetails;
    const belts = starts.map(() => new Belt(seed, figureCount));
    const world = new World({
      starts,
      arena: {
        server: rules.step,
        page: (player) => (belts[player] as Belt).move,
      },
      conditions: badConnection,
    });
    world.readInput = (player) => {
      const own = world.shownBy(player)[player];
      const step = Math.round(
        world.pages[player]?.mirror.visibleSteps.own ?? 0,
      );
      return own ? runWell(belts[player] as Belt, own, step) : idle;
    };
    const tellPages = (now: number) => {
      const { stopsAt = Infinity } = rules.details as ShredderDetails;
      if (stopsAt === Infinity || now % 100 > 0) return;
      for (const belt of belts) {
        if (world.room.step > stopsAt - shredder.runOutSteps + 6) {
          belt.stopsAt = stopsAt;
        }
      }
    };
    return { rules, world, belts, tellPages };
  }

  test("jumping over crates is predicted correctly", () => {
    const { world } = play([
      { x: -2.25, z: 5 },
      { x: 2.25, z: 5 },
    ]);
    world.run(3000);
    const corrections: number[] = [];
    let highest = 0;
    world.onCorrection = (_, meters) => corrections.push(meters);
    world.onFrame = (player) => {
      highest = Math.max(highest, world.shownBy(player)[player]?.y ?? 0);
    };
    world.run(25_000);
    expect(highest).toBeGreaterThan(1);
    const wrong = corrections.filter((meters) => meters > 0);
    expect(wrong.length / corrections.length).toBeLessThan(0.05);
  });

  test("everybody sees the same end, and the belt does not jump back", () => {
    const { rules, world, belts, tellPages } = play([
      { x: -2.25, z: 2 },
      { x: 2.25, z: 2 },
    ]);
    const shownDistances: number[] = [];
    while (world.now < 60_000) {
      world.run(10);
      tellPages(world.now);
      const { own } = world.pages[0]?.mirror.visibleSteps ?? { own: 0 };
      shownDistances.push(belts[0]?.distanceAt(own) ?? 0);
    }
    world.readInput = () => idle;
    world.run(3000);
    expect(rules.isOver).toBe(true);
    for (const player of world.pages.keys()) {
      expect(world.shownBy(player)).toEqual(world.room.pawns);
    }
    shownDistances.forEach((distance, index) => {
      expect(distance).toBeGreaterThanOrEqual(shownDistances[index - 1] ?? 0);
    });
  });
});
