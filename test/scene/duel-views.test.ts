import { type Bone, Vector3 } from "three";
import { describe, expect, test } from "vitest";
import {
  fieldOfView as bellFieldOfView,
  gameShot,
} from "../../src/client/scene/market-bell/market-bell-scenery.ts";
import {
  beamY,
  fakeX,
  frameZ,
} from "../../src/client/scene/market-bell/measures.ts";
import { Instruments } from "../../src/client/scene/market-bell/signals.ts";
import {
  MinigameCamera,
  type Shot,
} from "../../src/client/scene/minigame/minigame-camera.ts";
import { Pieces } from "../../src/client/scene/minigame/pieces.ts";
import { waterY } from "../../src/client/scene/pallet-sumo/measures.ts";
import { PalletScenery } from "../../src/client/scene/pallet-sumo/pallet.ts";
import {
  closeShot,
  fieldOfView as sumoFieldOfView,
  findSwimmingX,
  wideShot,
} from "../../src/client/scene/pallet-sumo/pallet-sumo-scenery.ts";
import { marketBell } from "../../src/shared/minigames/market-bell.ts";
import {
  Pallet,
  type PalletBreak,
  palletSumo,
} from "../../src/shared/minigames/pallet-sumo.ts";

/** The lower edge of the title and the upper edge of the cards. */
const [titleEnds, cardsBegin] = [0.16, 0.86];
/** The title covers so much of the left side, and the score of the right one. */
const [titleWidth, scoreBegins] = [0.31, 0.91];

function lookFrom(shot: Shot, fieldOfView: number) {
  const camera = new MinigameCamera(fieldOfView);
  camera.show(shot);
  camera.advance(0, Infinity);
  return (x: number, y: number, z: number) => {
    const place = { x: 0, y: 0 };
    expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
    return place;
  };
}

/** Remembers all pieces in the order in which they were added. */
class ListedPieces extends Pieces {
  readonly joints: Bone[] = [];

  override add(...options: Parameters<Pieces["add"]>): Bone {
    const joint = super.add(...options);
    this.joints.push(joint);
    return joint;
  }
}

describe("Palettensumo shows", () => {
  test("the whole pallet, and what is left of it later", () => {
    const placeOf = lookFrom(wideShot, sumoFieldOfView);
    const halfWidth = (palletSumo.plankCount * palletSumo.plankWidth) / 2;
    for (const side of [-1, 1]) {
      const near = placeOf(side * halfWidth, 0, palletSumo.halfLength);
      expect(near.x).toBeGreaterThan(0.02);
      expect(near.x).toBeLessThan(0.98);
      expect(near.y).toBeLessThan(cardsBegin);
    }
    const placeCloser = lookFrom(closeShot, sumoFieldOfView);
    const front = placeCloser(0, 0, palletSumo.halfLength);
    expect(front.y).toBeLessThan(cardsBegin);
  });

  test("everybody large enough to be recognized", () => {
    for (const shot of [wideShot, closeShot]) {
      const placeOf = lookFrom(shot, sumoFieldOfView);
      const height = placeOf(0, 0, 0).y - placeOf(0, 1.8, 0).y;
      expect(height).toBeGreaterThan(0.2);
    }
  });

  test("the loser in the water, close enough to the winner", () => {
    const pallet = new Pallet({ breaks: [], baths: [0, 0] });
    const wide = pallet.arenaAt(0);
    const narrow = { ...wide, halfWidth: 1.35 };
    // To the right if possible, because the ranking covers the left side.
    expect(findSwimmingX(0, narrow)).toBeCloseTo(2.45);
    expect(findSwimmingX(-0.8, narrow)).toBeCloseTo(2.45);
    // From the left end of a wide pallet, the right one is out of the picture.
    expect(findSwimmingX(-3.5, wide)).toBeLessThan(-4);
    expect(findSwimmingX(3.5, wide)).toBeGreaterThan(4);
  });

  test("which plank breaks next, and then lets it fall into the water", () => {
    const pieces = new ListedPieces();
    const scenery = new PalletScenery(pieces);
    const breaks: PalletBreak[] = [{ side: "LEFT", step: 60 }];
    const pallet = new Pallet({ breaks, baths: [0, 0] });
    const splashes: number[] = [];
    const show = (step: number) =>
      scenery.show(pallet, step, false, (x) => splashes.push(x));
    const [outermost, next] = pieces.joints as [Bone, Bone];
    // The planks come first, and the middle one consists of three pieces.
    const signs = pieces.joints.slice(palletSumo.plankCount + 2);
    const visibleSigns = () => signs.filter(({ scale }) => scale.x > 0);

    show(60 - palletSumo.announcedSteps - 1);
    expect(visibleSigns()).toHaveLength(0);
    expect(outermost.position.y).toBeCloseTo(0);
    show(45);
    expect(visibleSigns()).toHaveLength(1);
    expect(visibleSigns()[0]?.position.x).toBeLessThan(-2);
    expect(outermost.rotation.z).not.toBe(0);
    for (let step = 60; step < 100; step++) show(step);
    expect(outermost.position.y).toBeLessThan(waterY + 0.4);
    expect(next.position.y).toBeCloseTo(0);
    expect(visibleSigns()).toHaveLength(0);
    expect(splashes).toHaveLength(1);
  });
});

describe("Marktglocke shows", () => {
  const placeOf = lookFrom(gameShot, bellFieldOfView);

  test("the two and everything that makes noise, next to title and score", () => {
    for (const side of [-1, 1]) {
      // Also whoever has just been hit.
      const feet = placeOf(side * (marketBell.homeX + 1.2), 0, 0);
      expect(feet.x).toBeGreaterThan(0.1);
      expect(feet.x).toBeLessThan(0.9);
      const fake = placeOf(side * fakeX, beamY - 1.4, frameZ);
      expect(fake.x).toBeGreaterThan(titleWidth);
      expect(fake.x).toBeLessThan(scoreBegins);
      expect(fake.y).toBeGreaterThan(titleEnds);
    }
    const height = placeOf(0, 0, 0).y - placeOf(0, 1.8, 0).y;
    expect(height).toBeGreaterThan(0.33);
  });

  test("a signal in full with the very first picture", () => {
    const pieces = new ListedPieces();
    const instruments = new Instruments(pieces);
    // What hangs there and what makes its noise visible, one after the other.
    const noises = pieces.joints.filter((_, index) => index % 2 === 1);
    const isVisible = () => noises.map(({ scale }) => scale.x > 0.8);
    instruments.show(undefined, 0, false);
    expect(isVisible()).toEqual([false, false, false]);
    instruments.show({ kind: "BELL", seconds: 0 }, 0, false);
    expect(isVisible()).toEqual([true, false, false]);
    instruments.show({ kind: "PAN", seconds: 0 }, 0, true);
    expect(isVisible()).toEqual([false, true, false]);
    instruments.show({ kind: "HORN", seconds: 0.3 }, 0, false);
    expect(isVisible()).toEqual([false, false, true]);
    instruments.show({ kind: "HORN", seconds: 5 }, 0, false);
    expect(isVisible()).toEqual([false, false, false]);
  });
});
