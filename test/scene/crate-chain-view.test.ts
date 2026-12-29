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
import { crateChain as crateChainLook } from "../../src/client/minigames/crate-chain/crate-chain.ts";
import { createRandom } from "../../src/shared/random.ts";

const chainsDetails = ({ figureCount }: { figureCount: number }) => ({
  seed: 3,
  figureCount,
  presses: [],
});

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

test.each([4, 6])("the rows never get in each other's way (%i)", (count) => {
  const random = createRandom(1);
  const { chains } = createCrateChainRules({ figureCount: count, random });
  const [front, ramp] = crateChain.rows;
  const feet = placeOf({ x: chains.findX(0), ...ramp }).y;
  for (let from = -1; from < chains.length - 1; from++) {
    for (const kind of goodsKinds) {
      const start = chains.findStart(0, from);
      const end = chains.findEnd(0, from + 1);
      for (const { x, y, z } of findBow(
        start,
        end,
        kind,
        findFlightSteps(kind, 0),
      )) {
        // Nothing that is thrown in front covers anybody on the ramp.
        const top = placeOf({ x, y: y + 0.3, z }).y;
        const { y: hands } = placeOf({ x, y: ramp.y + 0.55, z: ramp.z });
        expect(top).toBeGreaterThan(hands);
      }
    }
  }
  const head = placeOf({ x: chains.findX(0), y: front.y + 2.1, z: front.z });
  expect(head.y).toBeGreaterThan(feet);
});

test("everybody sees their own team in front, and the server does not care", () => {
  const random = createRandom(1);
  const { chains, pawns } = createCrateChainRules({ figureCount: 6, random });
  const round = crateChainLook.start(chainsDetails(chains), 6);
  for (const own of [0, 4, -1, 2]) {
    round.join?.(own);
    const shown = round.arrange?.(pawns) ?? [];
    const team = own < 0 ? 0 : chains.findPlace(own).team;
    shown.forEach(({ x, z }, position) => {
      expect(x).toBe(pawns[position]?.x);
      const isFront = chains.findPlace(position).team === team;
      expect(z).toBe(crateChain.rows[isFront ? 0 : 1].z);
    });
    expect(round.waitingPawns.map(({ z }) => z)).toEqual(
      shown.map(({ z }) => z),
    );
  }
});
