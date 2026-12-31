import { describe, expect, test } from "vitest";
import {
  columnCount,
  countAllSpares,
  countSpares,
  createBarrels,
  findFailure,
  foresee,
  judgePull,
  layerCount,
  layerOf,
  listSafeSlots,
  placeOf,
  slotCount,
  stackSizes,
  takeBarrel,
  type Barrels,
} from "../src/shared/minigames/barrel-stack.ts";
import { range } from "./duel.ts";

/** What everybody reads on the lowest layer, a dash where nothing is. */
const readLayer = (missing: readonly number[]) => {
  const barrels = createBarrels(missing);
  return range(columnCount).map((slot) =>
    barrels[slot] ? judgePull(barrels, slot) : "-",
  );
};

describe("a layer", () => {
  test("says for every barrel what pulling it would do", () => {
    // Two outer ones can go, or the one in the middle, but not both.
    expect(readLayer([])).toEqual(["HOLDS", "TIGHT", "HOLDS"]);
    expect(readLayer([0])).toEqual(["-", "FALLS", "TIGHT"]);
    expect(readLayer([2])).toEqual(["TIGHT", "FALLS", "-"]);
    expect(readLayer([1])).toEqual(["FALLS", "-", "FALLS"]);
    expect(readLayer([0, 2])).toEqual(["-", "FALLS", "-"]);
  });

  test("tips over to the side where nothing carries it", () => {
    expect(findFailure(createBarrels([]))).toBeUndefined();
    expect(findFailure(createBarrels([0, 1]))).toEqual({ layer: 0, side: -1 });
    expect(findFailure(createBarrels([4, 5]))).toEqual({ layer: 1, side: 1 });
    expect(findFailure(createBarrels([6, 7, 8]))).toEqual({
      layer: 2,
      side: 0,
    });
  });

  test("only has so many barrels to spare", () => {
    expect(countSpares(createBarrels([]), 0)).toBe(2);
    expect(countSpares(createBarrels([0]), 0)).toBe(1);
    expect(countSpares(createBarrels([1]), 0)).toBe(0);
    expect(countAllSpares(createBarrels([0, 4]))).toBe(5);
  });
});

/** Every stack that somebody can get to without making it fall. */
function listStacks(): Barrels[] {
  const known = new Map<string, Barrels>();
  const waiting = [createBarrels([])];
  for (let next = waiting.pop(); next; next = waiting.pop()) {
    if (known.has(next.join())) continue;
    known.set(next.join(), next);
    for (const slot of listSafeSlots(next)) {
      waiting.push(takeBarrel(next, slot));
    }
  }
  return [...known.values()];
}

test("red always falls, and nothing else ever does", () => {
  const stacks = listStacks();
  expect(stacks.length).toBeGreaterThan(500);
  for (const barrels of stacks) {
    for (const slot of range(slotCount).filter((one) => barrels[one])) {
      const isRed = judgePull(barrels, slot) === "FALLS";
      const failure = findFailure(takeBarrel(barrels, slot));
      expect(failure !== undefined).toBe(isRed);
      // It is always the very layer somebody has pulled at.
      if (failure) expect(failure.layer).toBe(layerOf(slot));
      expect(listSafeSlots(barrels).includes(slot)).toBe(!isRed);
    }
    // Nothing is left exactly when everybody sees nothing but red.
    expect(countAllSpares(barrels) === 0).toBe(
      listSafeSlots(barrels).length === 0,
    );
  }
});

describe("thinking ahead", () => {
  /** Only the lowest layers still have something to spare. */
  const dead = range(layerCount - 2).map((layer) => (layer + 2) * 3 + 1);

  test("whoever finds nothing but red has lost", () => {
    expect(foresee(createBarrels([1, 4, ...dead]), 0)).toBe(-1);
  });

  test("whoever leaves nothing but red has won", () => {
    expect(foresee(createBarrels([1, 3, ...dead]), 0)).toBe(0);
    expect(foresee(createBarrels([1, 3, ...dead]), 1)).toBe(1);
  });

  test("two layers alike are bad for whoever has to begin", () => {
    expect(foresee(createBarrels([0, 3, ...dead]), 2)).toBe(-1);
    expect(foresee(createBarrels(dead), 1)).toBe(0);
    expect(foresee(createBarrels(dead), 4)).toBe(-1);
  });
});

test("slots are counted from the lower left", () => {
  expect(range(columnCount).map(placeOf)).toEqual([
    -stackSizes.distance,
    0,
    stackSizes.distance,
  ]);
});
