import { Vector3 } from "three";
import { expect, test } from "vitest";
import {
  fieldOfView,
  gameShot,
} from "../../src/client/scene/crate-chain/crate-chain-scenery.ts";
import { MinigameCamera } from "../../src/client/scene/minigame/minigame-camera.ts";
import {
  crateChain,
  createCrateChainRules,
  findBow,
  findFlightSteps,
  goodsKinds,
} from "../../src/shared/minigames/crate-chain.ts";
import { createRandom } from "../../src/shared/random.ts";

/** The upper edge of the cards with the players, as a share of the picture. */
const cardsBegin = 0.86;

const camera = new MinigameCamera(fieldOfView);
camera.show(gameShot);
camera.advance(0, Infinity);

function placeOf({ x, y, z }: { x: number; y: number; z: number }) {
  const place = { x: 0, y: 0 };
  expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
  return place;
}

test.each([4, 6])("everything %i figures do is visible", (figureCount) => {
  const random = createRandom(1);
  const { pawns, chains } = createCrateChainRules({ figureCount, random });
  for (const pawn of pawns) {
    expect(placeOf(pawn).y).toBeLessThan(cardsBegin);
    const head = placeOf({ ...pawn, y: pawn.y + 1.5 });
    expect(head.y).toBeGreaterThan(0.15);
    expect(head.x).toBeGreaterThan(0.1);
    expect(head.x).toBeLessThan(0.8);
  }
  for (const team of [0, 1] as const) {
    // The highest bow leads from the slides or onto the truck.
    for (let from = -1; from < chains.length; from++) {
      const start = chains.findStart(team, from);
      const end = chains.findEnd(team, from + 1);
      for (const kind of goodsKinds) {
        const bow = findBow(start, end, kind, findFlightSteps(kind, 0));
        const top = bow.reduce((high, one) => (one.y > high.y ? one : high));
        expect(placeOf(top).y).toBeGreaterThan(0.02);
      }
    }
  }
  expect(crateChain.rows[1].y).toBeGreaterThan(crateChain.rows[0].y);
});
