import { expect, test } from "vitest";
import { findGrowth, growField } from "../src/shared/minigames/field-size.ts";

test("everybody has about as much room, no matter how many there are", () => {
  const field = { halfWidth: 6, halfDepth: 4 };
  for (const [figureCount, share] of [
    [2, 1],
    [4, 1],
    [5, 1.25],
    [6, 1.5],
  ] as const) {
    const { halfWidth, halfDepth } = growField(field, figureCount);
    expect((halfWidth * halfDepth) / 24).toBeCloseTo(share, 1);
    expect(findGrowth(figureCount).radius ** 2).toBeCloseTo(share, 1);
  }
});

test("a field gets wider rather than deeper, like the picture of it", () => {
  const { width, depth } = findGrowth(6);
  expect(width).toBeGreaterThan(depth);
});
