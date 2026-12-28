import { describe, expect, test } from "vitest";
import {
  dialRadius,
  dialY,
  scaleX,
} from "../../src/client/scene/rigged-scales/measures.ts";
import {
  createGameShot,
  fieldOfView,
} from "../../src/client/scene/rigged-scales/rigged-scales-scenery.ts";
import { createScalesPawns } from "../../src/shared/minigames/rigged-scales.ts";
import { expectToBeVisible, lookFrom } from "./look-from.ts";

describe.each([2, 4, 6])("with %i figures", (figureCount) => {
  test("Falsche Waage shows everybody with a whole dial", () => {
    const placeOf = lookFrom(createGameShot(figureCount), fieldOfView);
    for (const { x, z } of createScalesPawns(figureCount)) {
      expect(expectToBeVisible(placeOf, x, z)).toBeGreaterThan(0.2);
      const middle = placeOf(x + scaleX, dialY, 0.6);
      const top = placeOf(x + scaleX, dialY + dialRadius, 0.6);
      const side = placeOf(x + scaleX - dialRadius, dialY, 0.6);
      expect(top.y).toBeGreaterThan(0);
      expect(side.x).toBeGreaterThan(0);
      // Large enough to read what the pointer says.
      expect(middle.y - top.y).toBeGreaterThan(0.06);
    }
  });
});
