import { Bone } from "three";
import { expect, test } from "vitest";
import { angleOf } from "../../src/client/minigames/rigged-scales/flat-picture.ts";
import type { Pieces } from "../../src/client/scene/minigame/pieces.ts";
import { Scales } from "../../src/client/scene/rigged-scales/scales.ts";
import type {
  Fault,
  ScalesRound,
} from "../../src/shared/minigames/rigged-scales.ts";
import { createPawn } from "../../src/shared/movement.ts";

/** One scale, and the angles that somebody reads from its dial. */
function hangUp() {
  const bones: Bone[] = [];
  const pieces = {
    add() {
      const bone = new Bone();
      bones.push(bone);
      return bone;
    },
  } as unknown as Pieces;
  const scales = new Scales(pieces, [{ x: 0, rope: { x: 0, z: 0 } }]);
  const [, pointer, flag] = bones as [Bone, Bone, Bone];
  return {
    /** Long enough for everything to come to rest. */
    show(round: ScalesRound, heldSteps: number, isOver: boolean) {
      const pawn = { ...createPawn(0, 0), heldSteps, freeSteps: 9 };
      const result = { isOver, isWinner: false, points: 0 };
      for (let frame = 0; frame < 120; frame++) {
        scales.show(0, pawn, round, result, frame / 60, 1 / 60, true);
      }
      return { pointer: pointer.rotation.z, flag: flag.rotation.z };
    },
  };
}

// The owner found it strange that both moved away when the round was over.
test.each<Fault>([
  { kind: "NONE" },
  { kind: "STONE", grams: 300 },
  { kind: "BALLOON", grams: 300 },
])("the dial says the same before and after the end: %o", (fault) => {
  const round: ScalesRound = { from: 0, target: 900, goods: "SAND", fault };
  const scale = hangUp();
  const before = scale.show(round, 90, false);
  const after = scale.show({ ...round, endsAt: 200 }, 90, true);
  expect(after.pointer).toBeCloseTo(before.pointer);
  expect(after.flag).toBeCloseTo(before.flag);
  // Exactly 900 grams lie on it, so it has to be exactly at the flag.
  expect(after.pointer).toBeCloseTo(after.flag);
});

test("the pointer moves from the first gram on, even below a balloon", () => {
  expect(angleOf(-400)).toBeLessThan(angleOf(-300));
  expect(angleOf(-300)).toBeLessThan(angleOf(0));
  // Not so far that it comes around to the largest weights.
  expect(angleOf(3000) - angleOf(-3000)).toBeLessThan(2 * Math.PI);
});
