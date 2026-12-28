import { describe, expect, test } from "vitest";
import {
  createGameShot,
  fieldOfView,
} from "../../src/client/scene/crosscut/crosscut-scenery.ts";
import {
  createCrosscutPawns,
  crosscut,
  findCrew,
  findTop,
} from "../../src/shared/minigames/crosscut.ts";
import { expectToBeVisible, lookFrom, usualHeight } from "./look-from.ts";

describe.each([4, 6])("with %i figures", (figureCount) => {
  test("Baumsäge shows everybody, all the way up to the last jump", () => {
    const placeOf = lookFrom(createGameShot(figureCount), fieldOfView);
    const pawns = createCrosscutPawns(figureCount);
    for (const team of [0, 1]) {
      const { left, right, top } = findCrew(team, figureCount);
      for (const position of [left, right]) {
        const size = expectToBeVisible(placeOf, pawns[position]?.x ?? 0, 0);
        expect(size).toBeGreaterThan(0.2);
      }
      const { speed, gravity } = crosscut.jump;
      const jump = top === undefined ? 0 : speed ** 2 / (2 * gravity);
      const person = top === undefined ? 0 : usualHeight + jump;
      const x = pawns[top ?? left]?.x ?? 0;
      expect(placeOf(x, findTop(1) + person, 0).y).toBeGreaterThan(0);
    }
  });
});
