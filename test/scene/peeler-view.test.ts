import { describe, expect, test } from "vitest";
import { rollerLift, rollerY } from "../../src/client/scene/peeler/measures.ts";
import {
  createGameShot,
  fieldOfView,
} from "../../src/client/scene/peeler/peeler-scenery.ts";
import { createPeelerPawns } from "../../src/shared/minigames/peeler.ts";
import { cardsBegin, lookFrom, usualHeight } from "./look-from.ts";

describe.each([2, 4, 6])("with %i figures", (figureCount) => {
  test("Schälmaschine shows everybody and the roller all the way up", () => {
    const placeOf = lookFrom(createGameShot(figureCount), fieldOfView);
    for (const { x } of createPeelerPawns(figureCount)) {
      const head = placeOf(x, usualHeight, 0);
      expect(head.x).toBeGreaterThan(0.03);
      expect(head.x).toBeLessThan(0.97);
      const hand = placeOf(x, 0.9, 0.7);
      expect(hand.y).toBeLessThan(cardsBegin - 0.08);
      expect(placeOf(x, rollerY + rollerLift, 0.7).y).toBeGreaterThan(0.02);
    }
  });
});
