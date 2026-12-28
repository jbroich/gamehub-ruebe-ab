import { describe, expect, test } from "vitest";
import {
  columnCount,
  createStack,
  findFailure,
  findLoad,
  findStrain,
  foreseeStrain,
  layerCount,
  placeOf,
  settleStack,
  shapeOfStack,
  slotCount,
  stackSizes,
  takeBarrel,
  type Stack,
} from "../src/shared/minigames/barrel-stack.ts";
import { range } from "./duel.ts";

const [left, right] = [-1, 1];

function wait(stack: Stack, steps: number): Stack {
  let current = stack;
  for (let step = 0; step < steps; step++) current = settleStack(current);
  return current;
}

/** Takes out one barrel after another, always once everything is calm. */
function takeCalmly(slots: readonly number[], from = createStack([])): Stack {
  return slots.reduce(
    (stack, slot) => wait(takeBarrel(stack, slot, left), 200),
    from,
  );
}

/** The largest strain on the way, until everything is calm or falls. */
function findPeak(stack: Stack, steps = 120): number {
  let current = stack;
  let peak = 0;
  for (let step = 0; step < steps; step++) {
    current = settleStack(current);
    peak = Math.max(peak, findStrain(current));
    if (peak >= 1) break;
  }
  return peak;
}

describe("a stack", () => {
  test("with all barrels stands straight and has nothing to worry about", () => {
    const stack = wait(createStack([]), 100);
    expect(findStrain(stack)).toBeCloseTo(0);
    const { top } = shapeOfStack(stack);
    const { barrel, board } = stackSizes;
    expect(top.y).toBeCloseTo(layerCount * (barrel.height + board.height));
    expect(top.angle).toBeCloseTo(0);
  });

  test("leans to where nothing carries it anymore", () => {
    const shapeWithout = (slot: number) =>
      shapeOfStack(wait(createStack([slot]), 100));
    const lowerLeft = shapeWithout(0);
    const lowerRight = shapeWithout(columnCount - 1);
    expect(lowerLeft.strains[0]).toBeLessThan(-0.2);
    expect(lowerLeft.top.x).toBeLessThan(-0.01);
    expect(lowerRight.top.x).toBeCloseTo(-lowerLeft.top.x);
    // The one in the middle only makes the board sag.
    const middle = wait(createStack([1]), 100);
    expect(shapeOfStack(middle).top.x).toBeCloseTo(0);
    expect(middle.bends[0]?.sway).toBeGreaterThan(0.3);
  });

  test("a board sags less the less there is above it", () => {
    const bends = range(layerCount).map((layer) => {
      const stack = wait(createStack([layer * columnCount + 1]), 100);
      return stack.bends[layer]?.sway ?? 0;
    });
    expect(bends).toEqual(bends.toSorted((one, other) => other - one));
    expect(new Set(bends).size).toBe(layerCount);
  });

  test("all barrels of a layer share the load", () => {
    const stack = wait(createStack([5]), 100);
    for (const layer of range(layerCount)) {
      const loads = range(columnCount).map((column) =>
        findLoad(stack, layer * columnCount + column),
      );
      const there = loads.filter(
        (_, column) => stack.barrels[layer * columnCount + column],
      );
      const sum = there.reduce((total, load) => total + load, 0);
      expect(sum).toBeCloseTo(shapeOfStack(stack).loads[layer] ?? NaN, 1);
    }
  });
});

describe("pulling out a barrel", () => {
  test("pushes the stack to whoever pulls, and more so if much rests on it", () => {
    const stack = createStack([]);
    const pushOf = (slot: number, side: number) =>
      takeBarrel(stack, slot, side).swaySpeed;
    expect(pushOf(4, left)).toBeLessThan(0);
    expect(pushOf(4, right)).toBeCloseTo(-pushOf(4, left));
    expect(pushOf(0, right)).toBeGreaterThan(pushOf(slotCount - 1, right));
  });

  test("hurts less if the stack sways away right now", () => {
    let swaying = takeBarrel(createStack([]), 10, right);
    const peaks = range(40).map(() => {
      swaying = settleStack(swaying);
      const isAwayFromLeft = swaying.swaySpeed > 0.05;
      const isTowardsLeft = swaying.swaySpeed < -0.05;
      const after = takeBarrel(swaying, 6, left);
      const swings = range(60).map((steps) =>
        Math.abs(wait(after, steps).sway),
      );
      return { isAwayFromLeft, isTowardsLeft, peak: Math.max(...swings) };
    });
    const worstAway = Math.max(
      ...peaks.filter((one) => one.isAwayFromLeft).map(({ peak }) => peak),
    );
    const bestTowards = Math.min(
      ...peaks.filter((one) => one.isTowardsLeft).map(({ peak }) => peak),
    );
    expect(worstAway).toBeLessThan(bestTowards);
  });

  test("whoever leaves one barrel in the middle gets a stack that wobbles", () => {
    const firm = takeCalmly([]);
    const loose = takeCalmly([3, 5]);
    expect(findFailure(loose)).toBeUndefined();
    const swingOf = (stack: Stack) => {
      const pushed = takeBarrel(stack, 10, right);
      return Math.max(
        ...range(90).map((steps) =>
          Math.abs(shapeOfStack(wait(pushed, steps)).top.x),
        ),
      );
    };
    expect(swingOf(loose)).toBeGreaterThan(1.7 * swingOf(firm));
    expect(findPeak(takeBarrel(loose, 10, right))).toBeGreaterThan(0.25);
  });
});

describe("what falls", () => {
  test("tips to the side without any support", () => {
    // Only the left one is left of the lowest layer.
    const stack = takeBarrel(takeCalmly([1]), 2, left);
    expect(findFailure(stack)).toMatchObject({ layer: 0, side: 1 });
    const other = takeBarrel(takeCalmly([1]), 0, left);
    expect(findFailure(other)).toMatchObject({ layer: 0, side: -1 });
  });

  test("is what a careful look has seen coming", () => {
    // From any stack two figures can leave behind, without a single exception.
    const visit = (stack: Stack, depth: number) => {
      for (const slot of stack.barrels.keys()) {
        if (!stack.barrels[slot]) continue;
        const foreseen = foreseeStrain(stack, slot);
        const taken = takeBarrel(stack, slot, right);
        if (foreseen >= 1.05) {
          expect(findPeak(taken, 90)).toBeGreaterThanOrEqual(1);
        } else if (depth > 0) {
          const calm = wait(taken, 150);
          if (!findFailure(calm)) visit(calm, depth - 1);
        }
        // What looks harmless is harmless, even if everything shakes.
        if (foreseen < 0.4) expect(findPeak(taken, 90)).toBeLessThan(1);
      }
    };
    visit(createStack([4]), 1);
  });
});

test("slots are counted from the lower left", () => {
  expect(range(columnCount).map(placeOf)).toEqual([
    -stackSizes.distance,
    0,
    stackSizes.distance,
  ]);
});
