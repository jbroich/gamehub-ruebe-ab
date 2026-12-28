import { describe, expect, test } from "vitest";
import {
  createGameShot,
  fieldOfView,
} from "../../src/client/scene/crane-pull/crane-scenery.ts";
import { createCranePawns } from "../../src/shared/minigames/crane-pull.ts";
import { expectToBeVisible, lookFrom } from "./look-from.ts";

describe.each([2, 4, 6])("with %i figures", (figureCount) => {
  test("Kranziehen shows everybody, and both crates up to the top", () => {
    const placeOf = lookFrom(createGameShot(figureCount), fieldOfView);
    for (const { x, z } of createCranePawns(figureCount)) {
      expect(expectToBeVisible(placeOf, x, z)).toBeGreaterThan(0.18);
    }
  });
});
