import { Vector3 } from "three";
import { describe, expect, test } from "vitest";
import {
  MinigameCamera,
  type ScreenPlace,
} from "../../src/client/scene/minigame/minigame-camera.ts";
import {
  boardHeight,
  shelfTop,
  shelfY,
  shutterZ,
} from "../../src/client/scene/stocktaking/measures.ts";
import { findPlaceInShelf } from "../../src/client/scene/stocktaking/shelf.ts";
import {
  fieldOfView,
  findGameShot,
} from "../../src/client/scene/stocktaking/stocktaking-scenery.ts";
import {
  findBay,
  findBayOf,
  findHalfDepth,
  placeCount,
  shelfHalfWidth,
  stocktaking,
} from "../../src/shared/minigames/stocktaking.ts";
import { bodyRadius } from "../../src/shared/movement.ts";

/** Where the title and the cards are, as a share of the picture. */
const titleEnds = 0.147;
const cardsBegin = 0.86;

describe.each([4, 6])("with %d figures", (figureCount) => {
  const camera = new MinigameCamera(fieldOfView);
  camera.show(findGameShot(figureCount));
  camera.advance(0, Infinity);
  const halfDepth = findHalfDepth(figureCount);

  function placeOf(x: number, y: number, z: number): ScreenPlace {
    const place = { x: 0, y: 0 };
    expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
    return place;
  }

  test("neither the title nor a head hides anything in the shelf", () => {
    // What lies on the upper board, and not only the frame around it.
    const highest = shelfTop - 0.25;
    const top = placeOf(-shelfHalfWidth, highest, shutterZ);
    expect(top.y).toBeGreaterThan(titleEnds);
    const bottom = placeOf(0, shelfY, shutterZ);
    // Even in the last row, and even the tallest one with the name above.
    const name = placeOf(0, 2.35, -halfDepth + bodyRadius);
    expect(name.y).toBeGreaterThan(bottom.y - 0.02);
  });

  test("whoever runs is in the picture and above the cards", () => {
    for (const side of [-1, 1]) {
      const x = side * shelfHalfWidth;
      const { y, x: across } = placeOf(x, 0, halfDepth - bodyRadius);
      expect(y).toBeLessThan(cardsBegin);
      expect(across).toBeGreaterThan(0.02);
      expect(across).toBeLessThan(0.98);
    }
  });
});

test("everything lies above the bay it belongs to", () => {
  const seen = new Set<string>();
  for (let place = 0; place < placeCount; place++) {
    const [x, y] = findPlaceInShelf(place);
    expect(findBay({ x })).toBe(findBayOf(place));
    expect(y).toBeGreaterThanOrEqual(shelfY);
    expect(y + 0.8).toBeLessThan(shelfY + stocktaking.boardCount * boardHeight);
    seen.add(`${x.toFixed(2)} ${y.toFixed(2)}`);
  }
  expect(seen.size).toBe(placeCount);
});
