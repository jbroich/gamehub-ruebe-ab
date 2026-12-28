import { expect, test } from "vitest";
import { traceLight } from "../../src/client/minigames/night-watchman/light.ts";
import {
  fieldOfView as nightFieldOfView,
  gameShot as nightShot,
} from "../../src/client/scene/night-watchman/night-watchman-scenery.ts";
import {
  createNightWatchmanRules,
  findAngle,
  isLit,
  nightWatchman,
} from "../../src/shared/minigames/night-watchman.ts";
import { createRandom } from "../../src/shared/random.ts";
import { expectToBeVisible, lookFrom } from "./look-from.ts";

test("the whole hall of Nachtwächter is in the picture, above the cards", () => {
  const placeOf = lookFrom(nightShot, nightFieldOfView);
  const { startX, halfDepth, box, halfWidth } = nightWatchman;
  for (const z of [-halfDepth + 0.5, 0, halfDepth - 0.5]) {
    for (const x of [startX, 0, box.x - 1]) {
      const size = expectToBeVisible(placeOf, x, z);
      expect(size).toBeGreaterThan(0.15);
    }
  }
  expect(placeOf(halfWidth, 1, 0).x).toBeLessThan(1);
});

test("the light of the torch is drawn exactly where the rules see somebody", () => {
  const { chair, beamHalfAngle, halfDepth } = nightWatchman;
  const room = { left: -7, back: -halfDepth, front: halfDepth };
  let checks = 0;
  for (let seed = 1; seed < 7; seed++) {
    const { cover } = createNightWatchmanRules({
      figureCount: 2,
      random: createRandom(seed * 104_729),
    }).details;
    for (const beam of [-0.5, -0.2, 0, 0.3, 0.5]) {
      const ends = traceLight(beam, cover, room);
      expect(ends.length).toBeGreaterThan(1);
      ends.forEach((end, index) => {
        const next = ends[index + 1];
        if (!next) return;
        // In the middle between two rays, so that no edge is too close.
        const middle = { x: (end.x + next.x) / 2, z: (end.z + next.z) / 2 };
        const width = Math.abs(findAngle(end) - findAngle(next));
        const at = (share: number) => ({
          x: chair.x + (middle.x - chair.x) * share,
          z: chair.z + (middle.z - chair.z) * share,
        });
        if (width < 0.01) return;
        checks++;
        expect(isLit(at(0.97), beam, cover)).toBe(true);
        const behind = at(1.03);
        const isInside = behind.x > room.left && Math.abs(behind.z) < halfDepth;
        if (isInside) expect(isLit(behind, beam, cover)).toBe(false);
      });
      const beside = beam + beamHalfAngle + 0.05;
      const dark = {
        x: chair.x - Math.cos(beside),
        z: chair.z + Math.sin(beside),
      };
      expect(isLit(dark, beam, cover)).toBe(false);
    }
  }
  expect(checks).toBeGreaterThan(60);
});
