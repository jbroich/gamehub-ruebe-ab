import { describe, expect, test } from "vitest";
import {
  createSausageRopeRules,
  findChainPlace,
  findJumpHeight,
  planRow,
  planSwings,
  readSkipping,
  sausageRope,
  type SausageRopeDetails,
  type Swing,
} from "../src/shared/minigames/sausage-rope.ts";
import {
  createPawn,
  idle,
  type Input,
  movePawns,
  type Pawn,
} from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

const { leastAir, mostAir, restSteps, sweptSteps, mercySteps } = sausageRope;
const everyPlan = Array.from({ length: 40 }, (_, seed) =>
  planSwings(createRandom(seed)),
);
const sweepsOf = (swings: readonly Swing[]) =>
  swings
    .flatMap(({ fall }) => fall?.to ?? [])
    .toSorted((one, other) => one - other);

/** Plays a whole round. Who presses the key in which step is up to the test. */
function play(
  figureCount: number,
  seed: number,
  isJumping: (position: number, step: number, sweeps: number[]) => boolean,
  changeInput: (input: Input, position: number, step: number) => Input = (
    input,
  ) => input,
) {
  const rules = createSausageRopeRules({
    figureCount,
    random: createRandom(seed),
  });
  // The same random numbers lead to the same plan.
  const sweeps = sweepsOf(planSwings(createRandom(seed)));
  let { pawns } = rules;
  const states: (readonly Pawn[])[] = [pawns];
  const known: SausageRopeDetails[] = [rules.details];
  while (!rules.isOver) {
    const step = states.length;
    const inputs = pawns.map((_, position) =>
      changeInput(
        { ...idle, jump: isJumping(position, step, sweeps) },
        position,
        step,
      ),
    );
    pawns = rules.step(pawns, inputs, step);
    states.push(pawns);
    known.push(rules.details);
  }
  const bumps = pawns.map((pawn) => readSkipping(pawn).bumps);
  return { rules, states, known, sweeps, bumps, steps: states.length - 1 };
}

/** Jumps so many steps before every sweep, with a short press. */
const jumpBefore = (lead: number) => (_: number, step: number, all: number[]) =>
  all.some((sweep) => step >= sweep - lead && step < sweep - lead + 3);

describe("what the cooks do", () => {
  test("is over in time, and gets faster", () => {
    for (const plan of everyPlan) {
      const sweeps = sweepsOf(plan);
      expect(sweeps.at(-1)).toBeGreaterThan(25 * 30);
      expect(sweeps.at(-1)).toBeLessThan(37 * 30);
      const [first = 0, second = 0] = sweeps;
      expect(second - first).toBeGreaterThan(50);
    }
  });

  test("always leaves enough time to land, to rest and to jump again", () => {
    const jump = 17 + restSteps;
    for (const plan of everyPlan) {
      const sweeps = sweepsOf(plan);
      sweeps.slice(1).forEach((sweep, index) => {
        const gap = sweep - (sweeps[index] ?? 0);
        expect(gap).toBeGreaterThanOrEqual(36);
        // Even if one jump was as late and the next one as early as possible.
        expect(gap).toBeGreaterThan(jump + 4);
      });
    }
  });

  test("has everything in every game: waiting, turning, and a second chain", () => {
    for (const plan of everyPlan) {
      const waits = plan.filter(({ fall, topAt }) => fall && fall.from > topAt);
      const turns = plan.filter(({ fall, side }) => fall && fall.side !== side);
      expect(waits.length).toBeGreaterThanOrEqual(5);
      expect(turns.length).toBeGreaterThanOrEqual(1);
      expect(plan.filter(({ chain }) => chain === 1)).toHaveLength(4);
      // Nobody is fooled before they have found the beat.
      expect(plan.slice(0, 4).some((swing) => waits.includes(swing))).toBe(
        false,
      );
    }
  });

  test("never lets both chains meet", () => {
    for (const plan of everyPlan.slice(0, 8)) {
      const second = plan.filter(({ chain }) => chain === 1);
      const from = (second[0]?.topAt ?? 0) + 1;
      const until = second.at(-1)?.topAt ?? 0;
      for (let step = from; step < until; step++) {
        const [one, other] = ([0, 1] as const).map((chain) => {
          const swing = plan.findLast(
            (each) => each.chain === chain && each.from <= step,
          );
          return findChainPlace(swing as Swing, step);
        });
        if (!one || !other) throw new Error("One of them is missing");
        const distance = Math.hypot(
          one.depth - other.depth,
          one.height - other.height,
        );
        expect(distance).toBeGreaterThan(0.9);
      }
    }
  });
});

test("a chain is on the ground in the step of its sweep, and never jumps", () => {
  for (const [index, swing] of (everyPlan[0] ?? []).entries()) {
    const { fall, topAt, isFirst, from, side } = swing;
    if (!isFirst) expect(findChainPlace(swing, from).height).toBeCloseTo(-1);
    expect(findChainPlace(swing, topAt).height).toBeCloseTo(1);
    if (!fall) continue;
    expect(findChainPlace(swing, fall.to).height).toBeCloseTo(-1);
    // It comes from the other side than it goes to.
    expect(
      Math.sign(findChainPlace(swing, fall.to - 3).depth) * fall.side,
      `swing ${index}`,
    ).toBe(-1);
    if (!isFirst) {
      expect(Math.sign(findChainPlace(swing, from + 3).depth)).toBe(side);
    }
    for (let step = from + 1; step <= fall.to; step++) {
      const [now, before] = [
        findChainPlace(swing, step),
        findChainPlace(swing, step - 1),
      ];
      const way = Math.hypot(
        now.depth - before.depth,
        now.height - before.height,
      );
      expect(way).toBeLessThan(0.3);
    }
  }
});

test("jumps are as high as those of all other games", () => {
  let pawn = createPawn(0, 0);
  const arena = { halfWidth: 5, halfDepth: 5, edge: "WALL" } as const;
  for (let age = 1; age <= 17; age++) {
    [pawn = pawn] = movePawns([pawn], [{ ...idle, jump: age === 1 }], arena);
    expect(findJumpHeight(age)).toBeCloseTo(pawn.y, 2);
  }
  // Whoever counts as being above it really is.
  expect(findJumpHeight(leastAir)).toBeGreaterThan(0.4);
  expect(findJumpHeight(mostAir)).toBeGreaterThan(0.4);
});

describe("jumping", () => {
  test("eight steps before every sweep gets nobody any bump", () => {
    const { bumps, steps } = play(4, 3, jumpBefore(8));
    // Only what was planned. What comes after that is still a surprise.
    expect(steps).toBeGreaterThan(900);
    const last = play(4, 3, jumpBefore(8)).sweeps.at(-1) ?? 0;
    const { states } = play(4, 3, jumpBefore(8));
    const then = states[last + 1] ?? [];
    expect(then.map((pawn) => readSkipping(pawn).bumps)).toEqual([0, 0, 0, 0]);
    expect(bumps).toHaveLength(4);
  });

  test("too early or too late does", () => {
    const { bumps } = play(2, 3, (position, step, sweeps) =>
      jumpBefore(position === 0 ? mostAir + 2 : 0)(position, step, sweeps),
    );
    expect(Math.min(...bumps)).toBeGreaterThan(12);
  });

  test("holding or hammering the key does not work", () => {
    const { bumps } = play(4, 5, (position, step, sweeps) => {
      if (position === 0) return true;
      if (position === 1) return step % 2 === 0;
      if (position === 2) return step % 10 < 3;
      return jumpBefore(8)(position, step, sweeps);
    });
    const [held = 0, hammered = 0, often = 0, played = 0] = bumps;
    expect(played).toBeLessThan(4);
    expect(held).toBeGreaterThan(12);
    expect(hammered).toBeGreaterThan(5);
    expect(often).toBeGreaterThan(5);
  });
});

test("whoever is hit flies over the next sweep, lands and goes on", () => {
  const { states, sweeps } = play(2, 4, (position, step, all) =>
    position === 0 ? false : jumpBefore(8)(position, step, all),
  );
  const [first = 0] = sweeps;
  const at = (step: number) => states[step]?.[0] as Pawn;
  expect(readSkipping(at(first - 1)).bumps).toBe(0);
  expect(readSkipping(at(first)).bumps).toBe(1);
  const heights = Array.from(
    { length: sweptSteps },
    (_, age) => at(first + age).y,
  );
  expect(Math.max(...heights)).toBeGreaterThan(2.5);
  expect(at(first + sweptSteps).y).toBe(0);
  expect(at(first + sweptSteps).staggerSteps).toBe(0);
  // Nobody gets two bumps without having had a chance in between.
  const hits = states.flatMap((pawns, step) => {
    const before = states[step - 1]?.[0];
    const now = pawns[0] as Pawn;
    const isNew =
      before && readSkipping(now).bumps > readSkipping(before).bumps;
    return isNew ? [step] : [];
  });
  hits.slice(1).forEach((step, index) => {
    expect(step - (hits[index] ?? 0)).toBeGreaterThan(mercySteps);
  });
});

test("what counts is when the key went down on the own screen", () => {
  // Two do exactly the same, but one of them sees everything ten steps later.
  const lag = 10;
  const { bumps, states, sweeps } = play(
    2,
    6,
    (position, step, all) =>
      jumpBefore(8)(position, position === 0 ? step : step - lag, all),
    (input, position, step) =>
      position === 0 ? input : { ...input, seenStep: Math.max(0, step - lag) },
  );
  const last = (sweeps.at(-1) ?? 0) + lag + 1;
  const then = states[last] ?? states.at(-1) ?? [];
  expect(then.map((pawn) => readSkipping(pawn).bumps)).toEqual([0, 0]);
  expect(bumps).toHaveLength(2);
});

test("nobody can know what a chain does before it is at the top", () => {
  const { known } = play(2, 7, () => false);
  known.forEach(({ swings }, step) => {
    for (const { fall, rests, topAt, from } of swings) {
      expect(from).toBeLessThanOrEqual(step);
      if (fall) expect(fall.from).toBeLessThanOrEqual(step);
      if (rests) expect(topAt).toBeLessThanOrEqual(step);
    }
  });
});

describe("the end", () => {
  test("comes right after the plan if somebody is ahead alone", () => {
    const { rules, sweeps, steps } = play(3, 8, (position, step, all) =>
      position === 1 ? jumpBefore(8)(position, step, all) : false,
    );
    expect(rules.details.isExtra).toBeUndefined();
    expect(steps).toBeLessThan((sweeps.at(-1) ?? 0) + 30);
    expect(rules.rank()[0]).toEqual([1]);
    expect(rules.rank().flat().toSorted()).toEqual([0, 1, 2]);
  });

  test("waits for a decision, but not forever", () => {
    const { rules, sweeps, steps } = play(3, 8, () => false);
    expect(rules.details.isExtra).toBe(true);
    expect(rules.details.sweepCount).toBe(
      sweeps.length + sausageRope.mostExtra,
    );
    expect(steps).toBeLessThan(45 * 30);
    expect(rules.rank()).toHaveLength(1);
  });
});

test.each([2, 3, 4, 5, 6])("%i fit into the row", (count) => {
  const { halfWidth, distance } = planRow(count);
  const { pawns } = createSausageRopeRules({
    figureCount: count,
    random: createRandom(1),
  });
  expect(pawns).toHaveLength(count);
  expect(pawns[0]?.x).toBeCloseTo(-halfWidth);
  expect(pawns.at(-1)?.x).toBeCloseTo(halfWidth);
  expect(distance).toBeGreaterThan(1.5);
});
