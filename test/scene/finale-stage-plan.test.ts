import { describe, expect, test } from "vitest";
import {
  crateSize,
  planStage,
} from "../../src/client/scene/finale/stage-plan.ts";

/** Every way in which a game may end. */
const endings: readonly (readonly (readonly number[])[])[] = [
  [[1], [0]],
  [[2], [0], [1]],
  [[3], [1], [0], [2]],
  [[3], [1], [0], [2], [5], [4]],
  [[0], [1, 2, 3, 4, 5]],
  [[0, 1], [2], [3]],
  [
    [0, 1, 2],
    [3, 4, 5],
  ],
  [
    [2, 3, 4, 5],
    [0, 1],
  ],
  [[0, 1, 2, 3, 4], [5]],
  [[0, 1]],
  [[0, 1, 2, 3, 4, 5]],
];

describe.each(endings.map((groups) => [JSON.stringify(groups), groups]))(
  "%s",
  (_, groups) => {
    const count = groups.flat().length;
    const { places, crates, isDraw } = planStage(groups);

    test("gives everybody a place of their own", () => {
      expect(places).toHaveLength(count);
      for (const [index, place] of places.entries()) {
        for (const other of places.slice(index + 1)) {
          expect(Math.abs(place.x - other.x)).toBeGreaterThan(1);
        }
        // Further out, the picture ends.
        expect(Math.abs(place.x)).toBeLessThan(4.3);
      }
    });

    test("puts whoever won on top, and nobody else as high", () => {
      const heights = groups.map((group) =>
        group.map((position) => places[position]?.y ?? 0),
      );
      if (isDraw) {
        expect(heights.flat().every((height) => height === 0)).toBe(true);
        return;
      }
      const [best = [], ...others] = heights;
      const lowestWinner = Math.min(...best);
      expect(Math.max(...best)).toBe(lowestWinner);
      let before = lowestWinner;
      for (const group of others) {
        expect(Math.max(...group)).toBeLessThan(lowestWinner);
        expect(Math.max(...group)).toBeLessThanOrEqual(before);
        before = Math.min(...group);
      }
    });

    test("lets nobody hang in the air", () => {
      for (const { x, y, z } of places) {
        if (y === 0) continue;
        const below = crates.filter(
          (crate) =>
            Math.abs(crate.x - x) < crateSize.width / 2 - 0.3 &&
            Math.abs(crate.z - z) < crateSize.depth / 2 - 0.3,
        );
        const tops = below.map((crate) => crate.y + crate.height);
        expect(Math.max(...tops)).toBeCloseTo(y);
        // And no crate does so, either.
        expect(Math.min(...below.map((crate) => crate.y))).toBe(0);
      }
    });
  },
);
