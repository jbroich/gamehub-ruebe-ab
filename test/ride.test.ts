import { describe, expect, test } from "vitest";
import { rideAlong } from "../src/client/minigames/shredder/ride.ts";
import { Belt } from "../src/shared/minigames/shredder.ts";
import { bodyRadius, createPawn } from "../src/shared/movement.ts";

describe("others, who are shown in the past,", () => {
  const belt = new Belt(1, 4);
  const seenStep = 90;
  const shownStep = 97;
  const [item] = belt.itemsAt(seenStep);
  if (!item) throw new Error("The belt is empty");
  const moved = belt.distanceAt(shownStep) - belt.distanceAt(seenStep);

  test("stay on their crate", () => {
    const onTop = { ...createPawn(item.x, item.z), y: item.height };
    const shown = rideAlong(onTop, belt, seenStep, shownStep);
    expect(shown.z).toBeCloseTo(item.z - moved);
  });

  test("are left alone if no crate carries them", () => {
    const farBehind = createPawn(item.x, item.z - 3);
    // Right next to it, where it just passes by.
    const side = item.x > 0 ? -1 : 1;
    const besides = createPawn(
      item.x + side * (item.halfWidth + bodyRadius + 0.1),
      item.z,
    );
    for (const pawn of [farBehind, besides]) {
      expect(rideAlong(pawn, belt, seenStep, shownStep)).toEqual(pawn);
    }
  });

  test("never jump from one place to another", () => {
    let previous: number | undefined;
    for (let z = item.z - 3; z < item.z + 3; z += 0.05) {
      const pawn = createPawn(item.x, z);
      const shown = rideAlong(pawn, belt, seenStep, shownStep).z;
      if (previous !== undefined) {
        expect(Math.abs(shown - previous)).toBeLessThan(0.15);
      }
      previous = shown;
    }
  });
});
