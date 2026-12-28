import { expect, test } from "vitest";
import { findGrowth } from "../../src/client/scene/minigame/answers.ts";

/** How large something looks from there, compared to a meter one meter away. */
const lookFrom = (kind: "HIT" | "WARN", distance: number) =>
  findGrowth(kind, distance) / distance;

test("a sign never looks larger because the camera is close", () => {
  const usual = lookFrom("WARN", 12);
  for (const distance of [3, 6, 9]) {
    expect(lookFrom("WARN", distance)).toBeCloseTo(usual);
  }
  // Two who touch right in front of the camera get a large star.
  expect(lookFrom("HIT", 6)).toBeGreaterThan(1.9 * lookFrom("HIT", 12));
});

test("nothing gets lost far away", () => {
  for (const kind of ["HIT", "WARN"] as const) {
    expect(lookFrom(kind, 40)).toBeCloseTo(lookFrom(kind, 15));
  }
});
