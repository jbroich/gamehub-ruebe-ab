import { describe, expect, test } from "vitest";
import {
  createGuardDogPawns,
  createGuardDogRules,
  distanceBetween,
  guardDog,
  type GuardDogDetails,
  lastStep,
  Yard,
} from "../src/shared/minigames/guard-dog.ts";
import type { Spot } from "../src/shared/minigames/leash.ts";
import { countSmallerTeam } from "../src/shared/minigames/teams.ts";
import { packPawn, unpackPawn } from "../src/shared/messages.ts";
import {
  bodyRadius,
  idle,
  type Input,
  type Pawn,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { badConnection, createWanderers, World } from "./network.ts";

const figureCounts = [4, 6];
const right: Input = { ...idle, x: 1 };
const left: Input = { ...idle, x: -1 };
const back: Input = { ...idle, z: -1 };
const front: Input = { ...idle, z: 1 };

type Steer = (pawn: Pawn, position: number, step: number) => Input;

/** Plays step by step, with everybody where the test wants them. */
function startRound(
  figureCount = 4,
  places: Readonly<Record<number, Partial<Pawn>>> = {},
) {
  const rules = createGuardDogRules({ figureCount, random: createRandom(1) });
  // Whoever does not matter waits in a corner, far away from everything.
  const { halfWidth, halfDepth } = rules.yard.plan;
  let pawns = rules.pawns.map((pawn, position): Pawn => ({
    ...pawn,
    ...(position >= rules.yard.dogCount && {
      x: halfWidth - 0.5 - 1.05 * (position - rules.yard.dogCount),
      z: halfDepth - 0.5,
    }),
    ...places[position],
  }));
  let step = 0;
  return {
    rules,
    yard: rules.yard,
    pawns: () => pawns,
    pawn: (position: number) => pawns[position] as Pawn,
    step: () => step,
    pass(count: number, steer: Steer = () => idle) {
      for (; count > 0; count--) {
        step++;
        const inputs = pawns.map((pawn, position) =>
          steer(pawn, position, step),
        );
        pawns = rules.step(pawns, inputs, step);
      }
    },
  };
}

const only =
  (wanted: number, input: Input): Steer =>
  (_, position) =>
    position === wanted ? input : idle;

/** Next to a tree, in front of it. */
const besideTree = (yard: Yard, tree = 1): Spot => {
  const { x, z } = yard.plan.trees[tree] as Spot;
  return { x, z: z + 0.9 };
};

describe("the yard", () => {
  test.each(figureCounts)("is fair to both sides (%i)", (figureCount) => {
    const yard = new Yard(figureCount);
    const { plan, dogCount } = yard;
    expect(dogCount).toBe(countSmallerTeam(figureCount));
    expect(plan.anchors).toHaveLength(dogCount);
    // Dogs get to every tree, but nowhere near a barrow, not even by biting.
    const closest = (spot: Spot) =>
      Math.min(...plan.anchors.map((anchor) => distanceBetween(anchor, spot)));
    for (const tree of plan.trees) {
      expect(closest(tree)).toBeLessThan(plan.chainLength - 1);
    }
    for (const barrow of plan.barrows) {
      expect(closest(barrow)).toBeGreaterThan(plan.chainLength + 1.9);
      expect(Math.abs(barrow.x)).toBeLessThan(plan.halfWidth - 0.5);
    }
    // Nobody wins by guarding a single tree: the other ones are enough.
    const restocked = Math.floor(lastStep / guardDog.restockSteps);
    const others = plan.trees.length - dogCount;
    expect(others * (plan.sausagesPerTree + restocked)).toBeGreaterThan(
      plan.goal,
    );
    // Left and right are the same.
    for (const spots of [plan.trees, plan.barrows, plan.anchors]) {
      const sum = spots.reduce((total, { x }) => total + x, 0);
      expect(sum).toBeCloseTo(0);
    }
  });

  test.each(figureCounts)("everybody has room at the start (%i)", (count) => {
    const pawns = createGuardDogPawns(count);
    const { plan, dogCount } = new Yard(count);
    pawns.forEach((pawn, index) => {
      for (const other of pawns.slice(index + 1)) {
        expect(distanceBetween(pawn, other)).toBeGreaterThan(2 * bodyRadius);
      }
      if (index < dogCount) return;
      for (const anchor of plan.anchors) {
        const distance = distanceBetween(anchor, pawn);
        expect(distance).toBeGreaterThan(plan.chainLength);
      }
    });
  });

  test("only knows teams of these sizes", () => {
    expect(() => new Yard(5)).toThrow(RangeError);
  });
});

describe("a dog", () => {
  test("only gets as far as its chain, and is yanked back there", () => {
    const { yard, pass, pawn } = startRound();
    const anchor = yard.anchorOf(0);
    let farthest = 0;
    let isYanked = false;
    for (let step = 0; step < 90; step++) {
      pass(1, only(0, { ...right, z: 0.3 }));
      farthest = Math.max(farthest, distanceBetween(anchor, pawn(0)));
      isYanked ||= pawn(0).staggerSteps > 0;
    }
    expect(farthest).toBeLessThanOrEqual(yard.plan.chainLength + 0.01);
    expect(farthest).toBeGreaterThan(yard.plan.chainLength - 0.3);
    expect(isYanked).toBe(true);
  });

  test("can run along the end of its chain without being yanked", () => {
    const { yard, pass, pawn } = startRound(4, { 0: { x: 5.2, z: -2.9 } });
    const anchor = yard.anchorOf(0);
    pass(25, (me, position) => {
      if (position !== 0) return idle;
      // Always at a right angle to the chain
      const out = { x: me.x - anchor.x, z: me.z - anchor.z };
      return { ...idle, x: -out.z / 6, z: out.x / 6 };
    });
    expect(pawn(0).staggerSteps).toBe(0);
    expect(pawn(0).z).toBeGreaterThan(0);
  });

  test("gets less far once its chain is around a hydrant", () => {
    const { yard, pass, pawn } = startRound(4, { 0: { x: -1.5, z: 1.4 } });
    const before = yard.rangeOf(0, pawn(0)).radius;
    pass(14, only(0, right));
    expect(pawn(0).leash).toHaveLength(1);
    expect(yard.rangeOf(0, pawn(0)).radius).toBeLessThan(before / 2);
    pass(30, only(0, left));
    expect(pawn(0).leash).toEqual([]);
    expect(yard.rangeOf(0, pawn(0)).radius).toBe(before);
  });

  test("two of them get knotted where their chains cross", () => {
    const { yard, pass, pawn } = startRound(6, {
      0: { x: -1, z: -0.8 },
      1: { x: 1, z: 0.2 },
    });
    const before = yard.rangeOf(0, pawn(0)).radius;
    const swap: Steer = (_, position) =>
      position === 0 ? right : position === 1 ? left : idle;
    pass(20, swap);
    const isKnotted = () =>
      [0, 1].map((dog) =>
        (pawn(dog).leash ?? []).some(({ side }) => side === 0),
      );
    expect(isKnotted()).toEqual([true, true]);
    expect(yard.rangeOf(0, pawn(0)).radius).toBeLessThan(before - 1);
    pass(40, (me, position, step) =>
      position < 2 ? swap(me, 1 - position, step) : idle,
    );
    expect(isKnotted()).toEqual([false, false]);
  });
});

describe("a thief", () => {
  test("pulls sausages off a tree, one after the other", () => {
    const yard = new Yard(4);
    const round = startRound(4, { 1: besideTree(yard) });
    const { pass, pawn, rules } = round;
    pass(guardDog.pullSteps - 1);
    expect(pawn(1)).toMatchObject({ pullSteps: guardDog.pullSteps - 1 });
    expect(pawn(1).loot).toBeUndefined();
    pass(1);
    expect(pawn(1).loot).toBe(1);
    const stock = yard.plan.sausagesPerTree;
    expect(rules.yard.details.trees).toEqual([stock, stock - 1]);
    pass(6 * guardDog.pullSteps);
    // More than that is more than anybody can carry.
    expect(pawn(1).loot).toBe(guardDog.mostLoot);
    // By now, the butcher has hung up new ones.
    expect(rules.yard.details.trees).toEqual([stock, stock]);
  });

  test("has to let go in order to jump", () => {
    const { pass, pawn } = startRound(4, { 1: besideTree(new Yard(4)) });
    pass(guardDog.pullSteps - 5);
    pass(1, only(1, { ...idle, jump: true }));
    expect(pawn(1).pullSteps).toBeUndefined();
    pass(3 * guardDog.pullSteps, only(1, { ...idle, jump: true }));
    expect(pawn(1).loot).toBeUndefined();
  });

  test("gets slower with every sausage, and is never as fast as a dog", () => {
    const wayOf = (loot: number) => {
      const { pass, pawn } = startRound(4, { 1: { x: -5, z: -3, loot } });
      pass(30, only(1, right));
      return pawn(1).x + 5;
    };
    const dogWay = (() => {
      const { pass, pawn } = startRound(4, { 0: { x: -3, z: -2.5 } });
      pass(30, only(0, right));
      return pawn(0).x + 3;
    })();
    const ways = [0, 1, 4].map(wayOf) as [number, number, number];
    expect(dogWay).toBeGreaterThan(ways[0] + 0.3);
    expect(ways[0]).toBeGreaterThan(ways[1] + 0.2);
    expect(ways[1]).toBeGreaterThan(ways[2] + 0.5);
  });

  test("brings everything to a barrow", () => {
    const { pass, pawn, rules, yard } = startRound(4, {
      1: { x: -3.5, z: 2.6, loot: 3 },
    });
    pass(20, only(1, left));
    expect(pawn(1).loot).toBeUndefined();
    expect(yard.details.barrows).toEqual([3, 0]);
    expect(yard.stolen).toBe(3);
    expect(rules.isOver).toBe(false);
  });

  test("loses everything when bitten, and the others may pick it up", () => {
    const { pass, pawn, yard } = startRound(4, {
      0: { x: 0, z: -1.6, facingX: 1, facingZ: 0 },
      1: { x: 1.6, z: -1.6, loot: 3 },
      2: { x: 5.6, z: -2.4 },
    });
    pass(1, only(0, { ...right, x: 0.1, shove: true }));
    expect(pawn(1).staggerSteps).toBe(guardDog.biteSteps);
    expect(pawn(1).loot).toBeUndefined();
    expect(yard.details.loose).toHaveLength(3);
    // They fly for a moment, so nobody catches them right away.
    pass(guardDog.landingSteps - 1);
    expect(yard.details.loose).toHaveLength(3);
    pass(60, (me, position) => {
      const [next] = yard.details.loose;
      if (position !== 2 || !next) return idle;
      const way = { x: next.x - me.x, z: next.z - me.z };
      const length = Math.hypot(way.x, way.z);
      return { ...idle, x: way.x / length, z: way.z / length };
    });
    const picked = pawn(2).loot ?? 0;
    expect(picked).toBeGreaterThan(0);
    expect(picked + yard.details.loose.length).toBeLessThanOrEqual(3);
  });

  test("cannot shove anybody", () => {
    const { pass, pawn } = startRound(4, {
      1: { x: -5, z: 1, facingX: 1, facingZ: 0 },
      2: { x: -3.8, z: 1 },
    });
    pass(1, only(1, { ...right, shove: true }));
    expect(pawn(2).staggerSteps).toBe(0);
  });
});

test("a dog brings back what lies around, to the emptiest tree", () => {
  const { pass, yard, rules } = startRound(4, {
    0: { x: 0, z: -1.6, facingX: 1, facingZ: 0 },
    1: { x: 1.6, z: -1.6, loot: 2 },
  });
  yard.details = { ...yard.details, trees: [5, 2] };
  pass(1, only(0, { ...right, x: 0.1, shove: true }));
  pass(guardDog.restockSteps - 2, (me, position) => {
    const [next] = yard.details.loose;
    if (position !== 0 || !next) return idle;
    const way = { x: next.x - me.x, z: next.z - me.z };
    const length = Math.hypot(way.x, way.z);
    return { ...idle, x: way.x / length, z: way.z / length };
  });
  expect(yard.details.loose).toEqual([]);
  expect(yard.details.trees).toEqual([5, 4]);
  expect(rules.isOver).toBe(false);
  // Trees also fill up by themselves, but never beyond what they can carry.
  pass(1);
  expect(yard.details.trees).toEqual([6, 5]);
  pass(9 * guardDog.restockSteps);
  const { sausagesPerTree } = yard.plan;
  expect(yard.details.trees).toEqual([sausagesPerTree, sausagesPerTree]);
});

describe("a chain that is off the ground", () => {
  /** The dog is far out, and somebody runs along between it and its kennel. */
  const crossing = (dog: Partial<Pawn>, input: Input = right) => {
    const { pass, pawn, yard } = startRound(4, {
      0: dog,
      1: { x: -1.2, z: -1.4, loot: 2 },
    });
    let mostStagger = 0;
    for (let step = 0; step < 20; step++) {
      pass(1, only(1, input));
      mostStagger = Math.max(mostStagger, pawn(1).staggerSteps);
    }
    return { mostStagger, pawn: pawn(1), loose: yard.details.loose.length };
  };
  const farOut = { x: 0.3, z: 1.6 };

  test("trips whoever runs into it", () => {
    const { mostStagger, loose, pawn } = crossing(farOut);
    expect(mostStagger).toBe(guardDog.tripSteps);
    expect(pawn.loot).toBeUndefined();
    expect(loose).toBe(2);
  });

  test("does nothing to whoever jumps over it", () => {
    const { mostStagger, pawn } = crossing(farOut, { ...right, jump: true });
    expect(mostStagger).toBe(0);
    expect(pawn.x).toBeGreaterThan(0.5);
    expect(pawn.loot).toBe(2);
  });

  test("lies on the ground as long as the dog is close to its kennel", () => {
    const { mostStagger } = crossing({ x: 0.3, z: 0 });
    expect(mostStagger).toBe(0);
  });

  test("sweeps away whoever just stands there, but only once", () => {
    const { pass, pawn } = startRound(4, {
      0: { x: -2.4, z: 1.4 },
      1: { x: -0.3, z: -1 },
    });
    const staggers: number[] = [];
    for (let step = 0; step < 45; step++) {
      const before = pawn(1).staggerSteps;
      pass(1, only(0, { ...right, z: 0.1 }));
      if (pawn(1).staggerSteps > before) staggers.push(step);
    }
    expect(staggers).toHaveLength(1);
  });

  test("counts where the player saw it", () => {
    const yard = new Yard(4);
    // Everybody else is far away.
    const pawns = createGuardDogPawns(4).map((pawn, position) =>
      position > 1 ? { ...pawn, x: 2 * position, z: 3 } : pawn,
    );
    const place = (dog: Spot): Pawn[] =>
      pawns.map((pawn, position) => {
        if (position === 0) return { ...pawn, ...dog };
        if (position > 1) return pawn;
        return { ...pawn, x: 0.1, z: -1, velocityX: 4.5 };
      });
    const present = place({ x: 0.55, z: 2.2 });
    const inputs = (seenPawns?: Pawn[]) => [idle, { ...right, seenPawns }];
    const [, hit] = yard.move(present, inputs(), 1);
    // By now, the dog has moved on, but nobody could see that yet.
    const [, missed] = yard.move(present, inputs(place({ x: -2, z: 1.9 })), 1);
    expect([hit?.staggerSteps, missed?.staggerSteps]).toEqual([
      guardDog.tripSteps,
      0,
    ]);
  });
});

describe("the end", () => {
  test("also comes in the frame, which only knows the step", () => {
    const { step, pawns } = createGuardDogRules({
      figureCount: 4,
      random: createRandom(1),
    });
    expect(step(pawns, [], 1)).toHaveLength(4);
  });

  test.each(figureCounts)("comes with the butcher (%i)", (figureCount) => {
    const { rules, pass, yard } = startRound(figureCount);
    pass(lastStep - 1);
    expect(rules.isOver).toBe(false);
    pass(1);
    expect(rules.isOver).toBe(true);
    const everybody = [...Array(figureCount).keys()];
    expect(rules.rank()).toEqual([
      everybody.slice(0, yard.dogCount),
      everybody.slice(yard.dogCount),
    ]);
  });

  test("comes earlier if enough is gone", () => {
    const { rules, pass, yard } = startRound(4, {
      1: { x: -4.2, z: 2.6, loot: 2 },
    });
    yard.details = { ...yard.details, barrows: [yard.plan.goal - 2, 0] };
    pass(12, only(1, left));
    expect(rules.isOver).toBe(true);
    expect(rules.rank()).toEqual([[1, 2, 3], [0]]);
    // What happens afterwards does not count anymore.
    const { details } = yard;
    pass(20, () => front);
    expect(yard.details).toBe(details);
  });
});

test.each(figureCounts)("nothing gets lost (%i)", (figureCount) => {
  const { rules, pass, pawns, yard } = startRound(figureCount, {});
  const wander = createWanderers(9, { shoveShare: 0.6, jumpShare: 0.2 });
  const { sausagesPerTree, trees } = yard.plan;
  let before = trees.length * sausagesPerTree;
  for (let step = 1; step < lastStep && !rules.isOver; step++) {
    const wasFull = yard.details.trees.every((one) => one === sausagesPerTree);
    pass(1, (pawn, position) => {
      const input = wander(position, step * 33);
      // Everybody is drawn to the middle, where something happens.
      return pawn.z > 1.5 && !yard.isDog(position)
        ? { ...back, x: input.x }
        : input;
    });
    const carried = pawns().reduce((sum, { loot = 0 }) => sum + loot, 0);
    const { details } = yard;
    const hanging = details.trees.reduce((sum, count) => sum + count, 0);
    const sum = carried + hanging + details.loose.length + yard.stolen;
    const isRestocked = step % guardDog.restockSteps === 0;
    if (!isRestocked && !wasFull) expect(sum).toBe(before);
    before = sum;
    expect(Math.min(...details.trees)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...details.trees)).toBeLessThanOrEqual(sausagesPerTree);
  }
});

test.each(figureCounts)("both sides come to the same result (%i)", (count) => {
  const rules = createGuardDogRules({
    figureCount: count,
    random: createRandom(5),
  });
  const page = new Yard(count);
  const readInput = createWanderers(3, { shoveShare: 0.4, jumpShare: 0.2 });
  let here: readonly Pawn[] = rules.pawns;
  let surprises = 0;
  for (let step = 1; step <= lastStep; step++) {
    const inputs = here.map((_, player) => readInput(player, step * 33));
    const text = JSON.stringify(rules.details);
    page.details = JSON.parse(text) as GuardDogDetails;
    // A page starts over from what the server says, as it arrives there.
    const packed = JSON.stringify(here.map(packPawn));
    const known = (JSON.parse(packed) as ReturnType<typeof packPawn>[]).map(
      unpackPawn,
    );
    const moved = page.move(known, inputs, step);
    here = rules.step(here, inputs, step);
    moved.forEach((pawn, position) => {
      const { loot, ...rest } = pawn;
      const { loot: actual, ...expected } = here[position] as Pawn;
      expect(rest).toEqual(expected);
      // Only the server knows who gets to a lost sausage first.
      if (loot !== actual) surprises++;
    });
  }
  expect(surprises).toBeLessThan(20);
});

test("with 100 ms delay, a dog feels its chain at once", () => {
  const rules = createGuardDogRules({
    figureCount: 4,
    random: createRandom(1),
  });
  const yards = rules.pawns.map(() => new Yard(4));
  const world = new World({
    starts: rules.pawns,
    arena: {
      server: rules.step,
      page: (player) => (yards[player] as Yard).move,
    },
    conditions: badConnection,
  });
  world.readInput = createWanderers(8, { shoveShare: 0.1 });
  const corrections: number[] = [];
  world.onCorrection = (player, meters) => {
    if (world.now > 2500 && player === 0) corrections.push(meters);
  };
  while (world.now < 20_000) {
    world.run(100);
    const text = JSON.stringify(rules.details);
    for (const yard of yards)
      yard.details = JSON.parse(text) as GuardDogDetails;
  }
  const wrong = corrections.filter((meters) => meters > 0.1);
  expect(corrections.length).toBeGreaterThan(100);
  expect(wrong.length / corrections.length).toBeLessThan(0.1);
});
