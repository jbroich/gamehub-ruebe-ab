import { describe, expect, test } from "vitest";
import {
  createGameShot,
  createIntroShot,
  fieldOfView,
} from "../../src/client/scene/floodlight/floodlight-scenery.ts";
import { cartPlace } from "../../src/client/scene/floodlight/truffles.ts";
import {
  countGuards,
  createFloodlightPawns,
  findYard,
} from "../../src/shared/minigames/floodlight.ts";
import { cardsBegin, lookFrom, usualHeight } from "./look-from.ts";

/** The right edge of the title and of the explanation. */
const titleEnds = 0.44;
const explanationEnds = 0.36;
/** The large number begins there. */
const meterBegins = 0.84;

describe.each([4, 6])("with %i figures", (figureCount) => {
  const pawns = createFloodlightPawns(figureCount);
  const guards = pawns.slice(0, countGuards(figureCount));

  test("the guards on the wall are between the title and the time", () => {
    const placeOf = lookFrom(createGameShot(figureCount), fieldOfView);
    for (const { x, y, z } of guards) {
      const head = placeOf(x, y + usualHeight, z);
      // With some room for the name.
      expect(head.y).toBeGreaterThan(0.05);
      expect(placeOf(x - 0.5, y, z).x).toBeGreaterThan(titleEnds);
      expect(placeOf(x + 0.5, y, z).x).toBeLessThan(meterBegins);
      expect(placeOf(x, y, z).y - head.y).toBeGreaterThan(0.08);
    }
  });

  test("everybody finds themselves next to the explanation", () => {
    const placeOf = lookFrom(createIntroShot(figureCount), fieldOfView);
    for (const { x, y, z } of pawns) {
      const { x: left, y: feet } = placeOf(x - 0.5, y, z);
      expect(left).toBeGreaterThan(explanationEnds);
      expect(placeOf(x + 0.5, y, z).x).toBeLessThan(1);
      expect(feet).toBeLessThan(cardsBegin);
      expect(placeOf(x, y + usualHeight, z).y).toBeGreaterThan(0.03);
    }
  });

  test("nobody can leave the picture, and neither can the loot", () => {
    const placeOf = lookFrom(createGameShot(figureCount), fieldOfView);
    const { halfWidth, backZ, frontZ } = findYard(figureCount);
    for (const side of [-1, 1]) {
      for (const z of [backZ + 0.5, frontZ - 0.5]) {
        const feet = placeOf(side * (halfWidth - 0.5), 0, z);
        expect(feet.x).toBeGreaterThan(0.02);
        expect(feet.x).toBeLessThan(0.98);
        expect(feet.y).toBeLessThan(cardsBegin);
      }
    }
    const cartX = halfWidth + cartPlace.away;
    expect(placeOf(cartX, cartPlace.y, cartPlace.z).x).toBeLessThan(0.97);
  });
});
