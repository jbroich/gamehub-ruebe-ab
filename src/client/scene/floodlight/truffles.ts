import type { Bone, Object3D } from "three";
import {
  countGuards,
  findYard,
  floodlight,
  isDazed,
  readThief,
} from "../../../shared/minigames/floodlight.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import { headingOf } from "../figures/follow-pawn.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, addThing, type Position, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCutout,
  type FlatPoint,
} from "../shapes/geometries.ts";

const size = { width: 0.56, height: 0.36, depth: 0.42 };
/** The middle of the cart, and how high its bed is. */
export const cartPlace = { away: 1.25, y: 0.42, z: 0.6 } as const;
const cratesPerLayer = 6;
/** The ring below somebody consists of so many pieces. */
const ringParts = 14;
const starsPerHead = 3;
/** How long the flash lasts, in seconds. */
const flashSeconds = 0.4;

/** Small, heavy, and worth more than everything around it. */
export function addTruffleCrate(
  parent: Object3D,
  position: Position,
  turn: number,
): void {
  buildCrate(addThing(parent, position, turn));
}

function buildCrate(crate: Thing): void {
  const { width, height, depth } = size;
  const box = createBox(width, height, depth, 0.025);
  addPart(crate, box, cel("#d8b06a"), [0, height / 2, 0]);
  const band = createBox(width + 0.03, 0.08, depth + 0.03, 0.01);
  addPart(crate, band, cel("#8c2f22"), [0, height / 2, 0]);
  for (const [x, z, radius] of [
    [-0.14, 0.05, 0.11],
    [0.12, -0.04, 0.13],
    [0.02, 0.11, 0.09],
  ] as const) {
    const truffle = createBall(radius, 10, 8);
    addPart(crate, truffle, cel("#4a3524"), [x, height + 0.01, z]);
  }
}

/** What thieves carry, have already got, and see when it hurts. */
export class Truffles {
  readonly #carried: readonly Bone[];
  readonly #safe: readonly Bone[];
  readonly #stars: readonly (readonly Bone[])[];
  readonly #flashes: readonly Bone[];
  readonly #danger: readonly (readonly Bone[])[];
  readonly #lifting: readonly (readonly Bone[])[];
  readonly #guardCount: number;
  readonly #cartX: number;

  constructor(pieces: Pieces, figureCount: number) {
    const { goals, halfWidth } = findYard(figureCount);
    this.#guardCount = countGuards(figureCount);
    this.#cartX = halfWidth + cartPlace.away;
    const thiefCount = figureCount - this.#guardCount;
    const forThieves = <Kind>(create: () => Kind) =>
      Array.from({ length: thiefCount }, create);
    this.#carried = forThieves(() => pieces.add(buildCrate));
    // Two may arrive in the same step.
    this.#safe = Array.from({ length: goals.stolen + 1 }, () =>
      pieces.add(buildCrate),
    );
    this.#stars = forThieves(() =>
      Array.from({ length: starsPerHead }, () => pieces.add(buildStar)),
    );
    this.#flashes = forThieves(() => pieces.add(buildFlash));
    const buildRing = (color: string) => () =>
      Array.from({ length: ringParts }, () =>
        pieces.add((part) => {
          const block = createBlock(0.2, 0.05, 0.13);
          addPart(part, block, flat(color)).castShadow = false;
        }),
      );
    this.#danger = forThieves(buildRing("#e8321e"));
    this.#lifting = forThieves(buildRing(palette.acid));
  }

  show(
    pawns: readonly Pawn[],
    stolen: number,
    time: number,
    turnToCamera: number,
  ): void {
    pawns.slice(this.#guardCount).forEach((pawn, index) => {
      const thief = readThief(pawn);
      const { hasLoot, litSteps, liftSteps, caughtSteps } = thief;
      this.#showCarried(
        this.#carried[index],
        pawn,
        hasLoot,
        time,
        turnToCamera,
      );
      const { catchSteps, liftSteps: whole } = floodlight;
      showRing(this.#danger[index], pawn, 0.78, litSteps / catchSteps);
      showRing(this.#lifting[index], pawn, 0.6, liftSteps / whole);
      const age = caughtSteps / stepsPerSecond;
      this.#showFlash(this.#flashes[index], caughtSteps > 0 ? age : 1, pawn);
      this.#stars[index]?.forEach((star, number) => {
        if (!isDazed(thief)) return hidePiece(star);
        const angle = time * 5 + (number / starsPerHead) * Math.PI * 2;
        const [aside, ahead] = [Math.cos(angle), Math.sin(angle)];
        star.position.set(
          pawn.x + aside * 0.52,
          1.95 + ahead * 0.06,
          pawn.z + ahead * 0.4,
        );
        star.rotation.z = angle;
        star.scale.setScalar(1);
      });
    });
    this.#safe.forEach((crate, index) => {
      if (index >= stolen) return hidePiece(crate);
      const layer = Math.floor(index / cratesPerLayer);
      const place = index % cratesPerLayer;
      crate.position.set(
        this.#cartX + ((place % 3) - 1) * 0.6,
        cartPlace.y + layer * 0.4,
        cartPlace.z + (place < 3 ? -0.24 : 0.24),
      );
      crate.scale.setScalar(1);
    });
  }

  #showCarried(
    crate: Bone | undefined,
    pawn: Pawn,
    hasLoot: boolean,
    time: number,
    turnToCamera: number,
  ): void {
    if (!crate) return;
    if (!hasLoot) return hidePiece(crate);
    const heading = headingOf(pawn);
    const seen = heading - turnToCamera * Math.sin(heading);
    const speed = Math.hypot(pawn.velocityX, pawn.velocityZ);
    const swing = 0.05 * Math.min(1, speed / 3) * Math.sin(time * 13);
    // High on the back, so that it can be seen from every side.
    crate.position.set(
      pawn.x - Math.sin(seen) * 0.48,
      pawn.y + 1.02 + swing,
      pawn.z - Math.cos(seen) * 0.48,
    );
    crate.rotation.set(-0.2, seen, swing);
    crate.scale.setScalar(1.25);
  }

  #showFlash(flash: Bone | undefined, age: number, pawn: Pawn): void {
    if (!flash) return;
    if (age > flashSeconds) return hidePiece(flash);
    const share = age / flashSeconds;
    flash.position.set(pawn.x, 1.2, pawn.z + 0.7);
    flash.scale.setScalar(0.5 + 0.7 * Math.sqrt(share));
    flash.rotation.z = share * 0.4;
  }
}

/** Fills up around the feet, beginning in the front. */
function showRing(
  parts: readonly Bone[] | undefined,
  { x, y, z }: Pawn,
  radius: number,
  share: number,
): void {
  parts?.forEach((part, index) => {
    if (index >= share * ringParts) return hidePiece(part);
    const angle = (index / ringParts) * Math.PI * 2;
    part.position.set(
      x + Math.sin(angle) * radius,
      y + 0.05,
      z + Math.cos(angle) * radius,
    );
    part.rotation.y = angle;
    part.scale.setScalar(1);
  });
}

function createStar(
  points: number,
  radius: number,
  waist: number,
): FlatPoint[] {
  return Array.from({ length: points * 2 }, (_, index) => {
    const angle = (index / (points * 2)) * Math.PI * 2 + Math.PI / 2;
    const reach = radius * (index % 2 === 0 ? 1 : waist);
    return [Math.cos(angle) * reach, Math.sin(angle) * reach];
  });
}

function buildStar(star: Thing): void {
  const cutout = createCutout(createStar(5, 0.17, 0.45));
  addPart(star, cutout, flat(palette.acid)).castShadow = false;
}

function buildFlash(flash: Thing): void {
  for (const [radius, color, z] of [
    [1.05, palette.acid, 0],
    [0.8, "#fff6d8", 0.02],
  ] as const) {
    const cutout = createCutout(createStar(11, radius, 0.66));
    addPart(flash, cutout, flat(color), [0, 0, z]).castShadow = false;
  }
}
