import type { Bone, Object3D } from "three";
import {
  floodlight,
  type FloodlightDetails,
} from "../../../shared/minigames/floodlight.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import { headingOf } from "../figures/follow-pawn.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, addThing, type Position, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBox,
  createCutout,
  type FlatPoint,
} from "../shapes/geometries.ts";

const size = { width: 0.56, height: 0.36, depth: 0.42 };
/** The middle of the cart, and how high its bed is. */
export const cartPlace = { x: 7.75, y: 0.42, z: 0.6 } as const;
const cratesPerLayer = 4;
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

/** Everything that thieves carry, have already got, and see when it hurts. */
export class Truffles {
  readonly #carried: readonly Bone[];
  readonly #safe: readonly Bone[];
  readonly #stars: readonly (readonly Bone[])[];
  readonly #flashes: readonly Bone[];

  constructor(pieces: Pieces, figureCount: number, goal: number) {
    this.#carried = Array.from({ length: figureCount }, () =>
      pieces.add(buildCrate),
    );
    // Two may arrive in the same step.
    this.#safe = Array.from({ length: goal + 1 }, () => pieces.add(buildCrate));
    this.#stars = Array.from({ length: figureCount }, () =>
      Array.from({ length: starsPerHead }, () => pieces.add(buildStar)),
    );
    this.#flashes = Array.from({ length: figureCount }, () =>
      pieces.add(buildFlash),
    );
  }

  /** @param seenStep Everybody finds out about it when they see it. */
  show(
    { thieves, stolen }: FloodlightDetails,
    pawns: readonly Pawn[],
    seenStep: number,
    time: number,
    turnToCamera: number,
  ): void {
    this.#carried.forEach((crate, position) => {
      const pawn = pawns[position];
      if (!pawn || !thieves[position]?.hasLoot) return hidePiece(crate);
      const heading = headingOf(pawn);
      const seen = heading - turnToCamera * Math.sin(heading);
      const speed = Math.hypot(pawn.velocityX, pawn.velocityZ);
      const swing = 0.05 * Math.min(1, speed / 3) * Math.sin(time * 13);
      crate.position.set(
        pawn.x - Math.sin(seen) * 0.5,
        pawn.y + 0.72 + swing,
        pawn.z - Math.cos(seen) * 0.5,
      );
      crate.rotation.set(-0.2, seen, swing);
      crate.scale.setScalar(1);
    });
    this.#safe.forEach((crate, index) => {
      if (index >= stolen) return hidePiece(crate);
      const layer = Math.floor(index / cratesPerLayer);
      const place = index % cratesPerLayer;
      crate.position.set(
        cartPlace.x + (place % 2 === 0 ? -0.33 : 0.33),
        cartPlace.y + layer * 0.4,
        cartPlace.z + (place < 2 ? -0.24 : 0.24),
      );
      crate.scale.setScalar(1);
    });
    this.#stars.forEach((stars, position) => {
      const pawn = pawns[position];
      const { blindedAt = -Infinity } = thieves[position] ?? {};
      const age = (seenStep - blindedAt) / stepsPerSecond;
      const isDazed = age >= 0 && age < floodlight.dazedSteps / stepsPerSecond;
      const flash = this.#flashes[position];
      if (flash) this.#showFlash(flash, isDazed ? age : Infinity, pawn);
      stars.forEach((star, index) => {
        if (!pawn || !isDazed) return hidePiece(star);
        const angle = time * 5 + (index / starsPerHead) * Math.PI * 2;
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
  }

  #showFlash(flash: Bone, age: number, pawn: Pawn | undefined): void {
    if (!pawn || age > flashSeconds) return hidePiece(flash);
    const share = age / flashSeconds;
    flash.position.set(pawn.x, 1.2, pawn.z + 0.7);
    flash.scale.setScalar(0.5 + 0.7 * Math.sqrt(share));
    flash.rotation.z = share * 0.4;
  }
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
