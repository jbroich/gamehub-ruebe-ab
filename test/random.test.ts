import { expect, test } from "vitest";
import {
  createRandom,
  drawFrom,
  drawInteger,
  type Random,
} from "../src/shared/random.ts";

const drawMany = (random: Random, count = 6000) =>
  Array.from({ length: count }, () => drawInteger(random, 1, 6));

test("the same seed leads to the same numbers, another one does not", () => {
  const numbers = drawMany(createRandom(7), 50);
  expect(drawMany(createRandom(7), 50)).toEqual(numbers);
  expect(drawMany(createRandom(8), 50)).not.toEqual(numbers);
});

test("every face of a die is about equally likely", () => {
  const counts = new Map<number, number>();
  for (const face of drawMany(createRandom(1))) {
    counts.set(face, (counts.get(face) ?? 0) + 1);
  }
  expect([...counts.keys()].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  for (const count of counts.values()) {
    expect(count).toBeGreaterThan(900);
    expect(count).toBeLessThan(1100);
  }
});

test("the limits of the generator stay within the limits of the draw", () => {
  const almostOne = 1 - 2 ** -32;
  expect(drawInteger(() => 0, 1, 6)).toBe(1);
  expect(drawInteger(() => almostOne, 1, 6)).toBe(6);
  expect(drawFrom(() => 0, ["a", "b"])).toBe("a");
  expect(drawFrom(() => almostOne, ["a", "b"])).toBe("b");
});

test("nothing can be drawn from an empty list", () => {
  expect(() => drawFrom(createRandom(1), [])).toThrow();
});
