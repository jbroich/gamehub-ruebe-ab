import { describe, expect, test } from "vitest";
import type { Show } from "../../src/client/minigames/kresse-says/show.ts";
import {
  createGameShot,
  fieldOfView,
  findHostPose,
} from "../../src/client/scene/kresse-says/kresse-says-scenery.ts";
import {
  hostPlace,
  signPlace,
  signReach,
} from "../../src/client/scene/kresse-says/measures.ts";
import { createKressePawns } from "../../src/shared/minigames/kresse-says.ts";
import { cardsBegin, lookFrom, usualHeight } from "./look-from.ts";

/** Below this, the news and the title are over. */
const newsEnd = 0.1;

describe.each([2, 4, 6])("with %i figures", (figureCount) => {
  const placeOf = lookFrom(createGameShot(figureCount), fieldOfView);

  test("everybody stands between the sign and the cards", () => {
    for (const { x, z } of createKressePawns(figureCount)) {
      for (const side of [-1, 1]) {
        const { x: across } = placeOf(x + side * 1.1, 0.9, z);
        expect(across).toBeGreaterThan(0.02);
        expect(across).toBeLessThan(0.98);
      }
      // With the ring around the own feet
      expect(placeOf(x, 0, z + 0.62).y).toBeLessThan(cardsBegin);
      const head = placeOf(x, usualHeight + 0.1, z);
      const { x: signX, y, z: signZ } = signPlace;
      expect(head.y).toBeGreaterThan(placeOf(signX, y - 0.8, signZ).y);
    }
  });

  test("nothing of the page covers her or the sign", () => {
    const { x, y, z } = signPlace;
    expect(placeOf(x, y + signReach, z).y).toBeGreaterThan(newsEnd);
    // The title ends there.
    expect(placeOf(x - signReach, y, z).x).toBeGreaterThan(0.25);
    expect(placeOf(hostPlace.x, hostPlace.y + 2.9, z).y).toBeGreaterThan(
      newsEnd,
    );
  });
});

test("her pose alone tells whether she means it", () => {
  const usual = { age: 9, commandAge: -Infinity, resultAge: -Infinity };
  for (let number = 0; number < 8; number++) {
    for (const command of [undefined, "LEFT"] as const) {
      const show = (hasZack: boolean): Show => ({
        ...usual,
        number,
        hasZack,
        ...(command && { command }),
      });
      expect(findHostPose(show(true))).toBe("POINT");
      expect(findHostPose(show(false))).not.toBe("POINT");
    }
  }
});
