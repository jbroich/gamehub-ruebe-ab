import type { Bone, Object3D } from "three";
import {
  findBayCenter,
  findBayOf,
  type Good,
  goods,
  placeCount,
  type Shelf,
  shelfHalfWidth,
  stocktaking,
} from "../../../shared/minigames/stocktaking.ts";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addThing, type Position } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBox,
  createCylinder,
  createPanel,
  createRing,
} from "../shapes/geometries.ts";
import { writeStencil } from "../shapes/stencil.ts";
import { buildGood } from "./goods.ts";
import {
  boardHeight,
  boxHeight,
  goodsZ,
  goodSize,
  shelfDepth,
  shelfTop,
  shelfY,
  shutterZ,
} from "./measures.ts";

const { bayCount, bayWidth, boardCount, placesPerBoard } = stocktaking;
const width = 2 * shelfHalfWidth;
const height = boardCount * boardHeight;
/** No good is there more often, not even after one was replaced. */
const mostOfAKind = 4;

/** Where the feet of something are that lies in this place. */
export function findPlaceInShelf(place: number): Position {
  const inBay = place % (boardCount * placesPerBoard);
  const board = Math.floor(inBay / placesPerBoard);
  const across = (inBay % placesPerBoard) - (placesPerBoard - 1) / 2;
  return [
    findBayCenter(findBayOf(place)) +
      across * (bayWidth / placesPerBoard) * 0.95,
    shelfY + board * boardHeight + 0.035,
    goodsZ,
  ];
}

/** Blue uprights and orange beams, as in every warehouse. */
export function addRack(hall: Object3D): void {
  const rack = addThing(hall);
  const back = createPanel(width, height);
  // Light enough that everything in front of it stands out.
  addPart(rack, back, cel("#c9b892"), [
    0,
    shelfY + height / 2,
    goodsZ - shelfDepth / 2,
  ]);
  for (let bay = 0; bay <= bayCount; bay++) {
    const x = -shelfHalfWidth + bay * bayWidth;
    const post = createBox(0.17, shelfTop, 0.14, 0.02);
    addPart(rack, post, cel("#2f6f9a"), [
      x,
      shelfTop / 2,
      goodsZ + shelfDepth / 2,
    ]);
    const wall = createBox(0.06, height, shelfDepth, 0.01);
    addPart(rack, wall, cel("#234f70"), [x, shelfY + height / 2, goodsZ]);
    for (let hole = 0; hole < 8; hole++) {
      addDecal(rack, createPanel(0.05, 0.09), flat("#163449"), [
        x,
        shelfY + 0.18 + hole * 0.31,
        goodsZ + shelfDepth / 2 + 0.075,
      ]);
    }
  }
  for (let board = 0; board <= boardCount; board++) {
    const y = shelfY + board * boardHeight;
    const wood = createBox(width, 0.05, shelfDepth, 0.01);
    addPart(rack, wood, cel(palette.darkPlank), [0, y, goodsZ]);
    for (let bay = 0; bay < bayCount; bay++) {
      const beam = createBox(bayWidth - 0.2, 0.11, 0.07, 0.015);
      addPart(rack, beam, cel(palette.orange), [
        findBayCenter(bay),
        y - 0.02,
        goodsZ + shelfDepth / 2,
      ]);
    }
  }
  addBase(hall);
  addBox(hall);
  // Whatever is in the shelf has to be seen, so nothing throws a shadow on it.
  rack.traverse((part) => {
    part.castShadow = false;
  });
}

/** Below the shelf, each bay says which one it is. */
function addBase(hall: Object3D): void {
  const base = addThing(hall);
  const frontZ = goodsZ + shelfDepth / 2 - 0.12;
  addPart(base, createBox(width, shelfY - 0.12, 0.6, 0.02), cel("#4b3a52"), [
    0,
    (shelfY - 0.12) / 2,
    frontZ - 0.3,
  ]);
  for (let bay = 0; bay < bayCount; bay++) {
    const sign = createPanel(1.05, 0.95);
    addDecal(base, sign, cel("#ffffff", { drawing: bayNumbers[bay] }), [
      findBayCenter(bay),
      1.02,
      frontZ + 0.012,
    ]);
  }
}

/** What the shutter disappears into. */
function addBox(hall: Object3D): void {
  const box = addThing(hall, [0, shelfTop + boxHeight / 2 + 0.05, goodsZ]);
  addPart(
    box,
    createBox(width + 0.5, boxHeight, shelfDepth + 0.5, 0.06),
    cel("#6b7a86"),
  );
  for (let bay = 0; bay <= bayCount; bay++) {
    const clamp = createBox(0.14, boxHeight + 0.06, shelfDepth + 0.56, 0.02);
    addPart(box, clamp, cel("#465460"), [
      -shelfHalfWidth + bay * bayWidth,
      0,
      0,
    ]);
  }
  box.traverse((part) => {
    part.castShadow = false;
  });
}

function createNumber(text: string, paper: string, ink: string): Drawing {
  return {
    width: 256,
    height: 232,
    draw(context) {
      context.fillStyle = paper;
      context.fillRect(0, 0, 256, 232);
      context.strokeStyle = ink;
      context.lineWidth = 12;
      context.strokeRect(12, 12, 232, 208);
      writeStencil(context, text, { x: 128, y: 46, height: 140, weight: 0.2 });
    },
  };
}

const bayNumbers = Array.from({ length: bayCount }, (_, bay) =>
  createNumber(String(bay + 1), palette.acid, palette.ink),
);

/** Everything that can lie in the shelf. The shelf decides where. */
export class Stock {
  readonly #pools: ReadonlyMap<Good, readonly Bone[]>;
  /** Marks where something was different. */
  readonly #rings: readonly Bone[];

  constructor(pieces: Pieces) {
    this.#pools = new Map(
      goods.map((good) => [
        good,
        Array.from({ length: mostOfAKind }, () => pieces.add(buildGood[good])),
      ]),
    );
    this.#rings = Array.from({ length: 2 }, () =>
      pieces.add((piece) => {
        const ring = createRing(0.66, 0.085, 8, 30);
        addPart(piece, ring, flat(palette.red));
        for (let stroke = 0; stroke < 4; stroke++) {
          const angle = (stroke + 0.5) * (Math.PI / 2);
          const mark = createCylinder(0.04, 0.04, 0.22, 6);
          const part = addPart(piece, mark, flat(palette.red), [
            Math.cos(angle) * 0.85,
            Math.sin(angle) * 0.85,
            0,
          ]);
          part.rotation.z = angle - Math.PI / 2;
        }
      }),
    );
  }

  /**
   * @param ghosts What is not there anymore, but has to be seen once more.
   * @param pulse From 0 to 1, for everything that wants to be noticed.
   */
  show(
    shelf: Shelf | undefined,
    marked: readonly number[],
    ghosts: ReadonlyMap<number, Good>,
    pulse: number,
  ): void {
    const used = new Map<Good, number>();
    const put = (good: Good, place: number, scale: number, lift: number) => {
      const count = used.get(good) ?? 0;
      used.set(good, count + 1);
      const joint = this.#pools.get(good)?.[count];
      if (!joint) return;
      const [x, y, z] = findPlaceInShelf(place);
      joint.position.set(x, y + lift, z + lift);
      joint.scale.setScalar(scale);
      // Nobody has ever straightened anything here.
      joint.rotation.y = (((place * 7) % 5) - 2) * 0.07;
    };
    for (let place = 0; place < placeCount; place++) {
      const good = shelf?.[place];
      if (good) put(good, place, goodSize, 0);
    }
    for (const [place, good] of ghosts)
      put(good, place, goodSize * (0.8 + 0.15 * pulse), 0.08);
    for (const [good, joints] of this.#pools) {
      joints.forEach((joint, index) => {
        if (index >= (used.get(good) ?? 0)) hidePiece(joint);
      });
    }
    this.#rings.forEach((ring, index) => {
      const place = marked[index];
      if (place === undefined) return hidePiece(ring);
      const [x, y] = findPlaceInShelf(place);
      ring.position.set(x, y + 0.56, shutterZ + 0.05);
      ring.scale.setScalar(0.92 + 0.1 * pulse);
    });
  }
}

const slatCount = 9;
const slatHeight = height / slatCount;

/** One drawing across all slats, so that the word falls apart as it opens. */
const lettering: Drawing = {
  width: 2048,
  height: Math.round((2048 * height) / width),
  draw(context) {
    const { width: right, height: bottom } = lettering;
    context.fillStyle = "#8f9da6";
    context.fillRect(0, 0, right, bottom);
    context.fillStyle = "#a9b6bd";
    const slat = bottom / slatCount;
    for (let row = 0; row < slatCount; row++) {
      context.fillRect(0, row * slat, right, slat * 0.42);
    }
    // Somebody has a brush and an opinion.
    context.strokeStyle = palette.ink;
    const text = { x: right / 2 + 10, y: bottom * 0.2, height: bottom * 0.56 };
    writeStencil(context, "INVENTUR", { ...text, weight: 0.24 });
    context.strokeStyle = palette.acid;
    const front = { ...text, x: right / 2, y: bottom * 0.185 };
    writeStencil(context, "INVENTUR", { ...front, weight: 0.15 });
    context.strokeStyle = palette.red;
    writeStencil(context, "FINGER WEG!", {
      x: right * 0.79,
      y: bottom * 0.775,
      height: bottom * 0.095,
      weight: 0.18,
    });
  },
};

/** Comes down rattling. What happens behind it, nobody wants to have seen. */
export class Shutter {
  readonly #slats: readonly Bone[];

  constructor(pieces: Pieces) {
    this.#slats = Array.from({ length: slatCount }, (_, index) =>
      pieces.add((piece) => {
        const isLast = index === slatCount - 1;
        const shape = createBox(width - 0.02, slatHeight * 0.96, 0.07, 0.02);
        const steel = cel(isLast ? palette.acid : "#8f9da6");
        addPart(piece, shape, steel);
        if (isLast) return;
        const face = createPanel(width - 0.06, slatHeight * 0.9);
        const uv = face.getAttribute("uv");
        for (let corner = 0; corner < uv.count; corner++) {
          uv.setY(corner, 1 - (index + 1 - uv.getY(corner)) / slatCount);
        }
        addDecal(
          piece,
          face,
          cel("#ffffff", { drawing: lettering }),
          [0, 0, 0.041],
        );
      }),
    );
  }

  /** @param openShare From 0, closed, to 1. */
  show(openShare: number, shake: number): void {
    const lift = openShare * (height + 0.1);
    const highest = shelfTop + boxHeight * 0.45;
    this.#slats.forEach((slat, index) => {
      const y = shelfTop - (index + 0.5) * slatHeight + lift;
      const isRolledUp = y > highest;
      slat.position.set(
        shake * (index % 2 ? 1 : -1),
        Math.min(y, highest),
        // Rolled up, they are inside of the box, one behind the other.
        isRolledUp ? goodsZ : shutterZ,
      );
      slat.scale.setScalar(isRolledUp ? 0.98 : 1);
    });
  }
}
