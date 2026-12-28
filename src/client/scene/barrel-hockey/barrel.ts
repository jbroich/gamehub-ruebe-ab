import { type Bone, Matrix4, Quaternion, Vector3 } from "three";
import {
  barrelHockey,
  type Barrel,
} from "../../../shared/minigames/barrel-hockey.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, layDown, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBox,
  createCone,
  createCylinder,
  createRing,
} from "../shapes/geometries.ts";
import { barrelLength } from "./measures.ts";

const { radius } = barrelHockey.barrel;
/** So long after a goal, the old one is still to be seen. */
const visibleRest = 30;

/** Full of herring, and it wants to get away from here. */
export class BarrelView {
  readonly #barrel: Bone;
  readonly #ring: Bone;
  readonly #arrow: Bone;
  readonly #axle = new Vector3();
  readonly #up = new Vector3(0, 1, 0);
  readonly #ahead = new Vector3();
  readonly #turn = new Matrix4();
  readonly #roll = new Quaternion();

  constructor(pieces: Pieces) {
    this.#barrel = pieces.add(buildBarrel);
    this.#ring = pieces.add(buildRing);
    this.#arrow = pieces.add(buildArrow);
  }

  show(barrel: Barrel, beat: number): void {
    const { x, y, z, turns, rolled, restSteps } = barrel;
    const isVisible = y < barrelHockey.dropHeight - 0.5;
    const hasGone = restSteps > visibleRest;
    // Before it comes down, everybody sees where. And afterwards, nobody has to
    // search for it behind all those bodies.
    const isComing = y > 0.4;
    const isInPlay = restSteps === 0;
    this.#ring.position.set(x, 0.02, z);
    this.#ring.scale.setScalar(
      isInPlay ? 1 + (isComing ? 0.12 * Math.sin(beat * 14) : 0) : 0,
    );
    this.#arrow.position.set(x, 1.75 + 0.12 * Math.sin(beat * 7), z);
    this.#arrow.scale.setScalar(isInPlay && !isComing ? 1 : 0);
    if (!isVisible || hasGone) return hidePiece(this.#barrel);
    const angle = turns * 2 * Math.PI;
    this.#axle.set(Math.sin(angle), 0, Math.cos(angle));
    this.#ahead.crossVectors(this.#axle, this.#up);
    this.#turn.makeBasis(this.#ahead, this.#axle, this.#up);
    this.#barrel.quaternion.setFromRotationMatrix(this.#turn);
    // Built upright, so it rolls around what was its height.
    this.#roll.setFromAxisAngle(this.#up, rolled / radius);
    this.#barrel.quaternion.multiply(this.#roll);
    this.#barrel.position.set(x, y + radius, z);
    this.#barrel.scale.setScalar(1);
  }
}

/** Upright, with its middle at the origin. */
function buildBarrel(barrel: Thing): void {
  const half = barrelLength / 2;
  const wood = cel("#c98a45");
  const darkWood = cel("#a86a30");
  const iron = cel("#39505c");
  for (const side of [-1, 1]) {
    const upper = side > 0;
    const [top, bottom] = upper
      ? [radius * 0.84, radius]
      : [radius, radius * 0.84];
    const stave = createCylinder(top, bottom, half, 22);
    addPart(barrel, stave, wood, [0, (side * half) / 2, 0]);
    const lid = createCylinder(radius * 0.74, radius * 0.74, 0.02, 22);
    addPart(barrel, lid, darkWood, [0, side * half, 0]);
    for (const [at, size] of [
      [0.22, 1.01],
      [0.86, 0.92],
    ] as const) {
      const hoop = createCylinder(radius * size, radius * size, 0.1, 24);
      addPart(barrel, hoop, iron, [0, side * half * at, 0]);
    }
  }
  // Without stripes, nobody would see how fast it rolls.
  for (let stripe = 0; stripe < 3; stripe++) {
    const angle = (stripe / 3) * 2 * Math.PI;
    for (const side of [-1, 1]) {
      const patch = createBox(0.2, half * 0.42, 0.03, 0.01);
      const color = stripe === 0 ? palette.red : palette.bone;
      const reach = radius * 0.945;
      const part = addPart(barrel, patch, cel(color), [
        Math.sin(angle) * reach,
        side * half * 0.54,
        Math.cos(angle) * reach,
      ]);
      part.rotation.order = "YXZ";
      part.rotation.set(side * -0.13, angle, 0);
    }
  }
}

function buildRing(ring: Thing): void {
  for (const [size, thickness, color, y] of [
    [1.02, 0.17, palette.ink, 0],
    [1.02, 0.11, palette.acid, 0.01],
  ] as const) {
    const paint = flat(color, { isPulledForward: true });
    const shape = createRing(size, thickness, 4, 36);
    layDown(addDecal(ring, shape, paint, [0, y, 0])).scale.z = 0.05;
  }
}

/** Points at the barrel from above everybody's heads. */
function buildArrow(arrow: Thing): void {
  const tip = createCone(0.3, 0.42, 4);
  addPart(arrow, tip, cel(palette.acid), [0, 0, 0]).rotation.x = Math.PI;
  const shaft = createBox(0.2, 0.32, 0.2, 0.03);
  addPart(arrow, shaft, cel(palette.acid), [0, 0.34, 0]);
}
