import type { Bone } from "three";
import {
  potatoCannon as rules,
  type Yard,
} from "../../../shared/minigames/potato-cannon.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import {
  findAimLength,
  findFuse,
} from "../../minigames/potato-cannon/shown-yard.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, layDown, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import type { Shower } from "../minigame/shower.ts";
import {
  createBall,
  createBox,
  createCone,
  createCylinder,
  createDisc,
  createRing,
} from "../shapes/geometries.ts";
import { wall } from "./measures.ts";

const barrelRadius = 0.3;
/** Above the wall. */
const barrelHeight = rules.muzzleHeight - rules.wallHeight;
/** From the point around which it turns to its other end. */
const tailLength = 0.42;
const dotDistance = 0.5;
const dotCount = 32;
const recoil = 0.42;

/** A stove pipe, a gas bottle and a lot of bad ideas. */
export class Cannon {
  readonly #body: Bone;
  readonly #spark: Bone;
  readonly #dots: readonly Bone[];
  readonly #hotDots: readonly Bone[];
  readonly #smoke: Shower;
  readonly #position: number;
  /** Which potato was the last one that left it. */
  #latest = "";

  constructor(pieces: Pieces, position: number, smoke: Shower) {
    this.#position = position;
    this.#smoke = smoke;
    this.#body = pieces.add(buildCannon);
    this.#spark = pieces.add(buildSpark);
    const createDots = (color: string, size: number) =>
      Array.from({ length: dotCount }, () =>
        pieces.add((dot) => buildDot(dot, color, size)),
      );
    this.#dots = createDots(palette.bone, 0.09);
    this.#hotDots = createDots(palette.red, 0.11);
  }

  /**
   * @param step In which this cannon has to be shown.
   * @returns whether it has just gone off.
   */
  show(
    yard: Yard,
    pawn: Pawn,
    step: number,
    crates: readonly number[],
    { isAiming, beat }: { isAiming: boolean; beat: number },
  ): boolean {
    const pivot = yard.pivotOf(this.#position);
    const shot = yard
      .shotsUntil(step)
      .findLast(({ position }) => position === this.#position);
    const since = shot
      ? (step - shot.step - rules.fuse) / stepsPerSecond
      : Infinity;
    const isOff = since >= 0;
    const kick = isOff ? recoil * Math.exp(-since * 7) : 0;
    this.#body.position.set(
      pivot.x - pawn.facingX * kick,
      pawn.y,
      pivot.z - pawn.facingZ * kick,
    );
    this.#body.rotation.set(
      -kick * 0.35,
      Math.atan2(pawn.facingX, pawn.facingZ),
      0,
    );
    this.#body.scale.setScalar(1);
    const fuse = findFuse(yard, pawn);
    this.#showSpark(pivot, pawn, fuse, beat);
    const length = isAiming
      ? findAimLength(yard, pawn, this.#position, crates)
      : 0;
    this.#showDots(pivot, pawn, length, fuse !== undefined);
    if (!shot || !isOff) return false;
    const id = yard.launch(shot).id;
    if (id === this.#latest) return false;
    this.#latest = id;
    const mouth = rules.barrelLength + 0.15;
    this.#smoke.burst(
      {
        x: pivot.x + shot.directionX * mouth,
        y: pawn.y + barrelHeight,
        z: pivot.z + shot.directionZ * mouth,
      },
      {
        count: 9,
        spread: 0.9,
        rise: 1,
        drift: { x: shot.directionX * 2.6, z: shot.directionZ * 2.6 },
      },
    );
    return true;
  }

  /** At the tail, right in front of whoever has lit it. */
  #showSpark(
    { x, z }: { x: number; z: number },
    pawn: Pawn,
    fuse: number | undefined,
    beat: number,
  ): void {
    if (fuse === undefined) return hidePiece(this.#spark);
    const reach = tailLength + 0.3 * fuse;
    this.#spark.position.set(
      x - pawn.facingX * reach,
      pawn.y + barrelHeight + 0.42,
      z - pawn.facingZ * reach,
    );
    this.#spark.rotation.set(beat * 3, beat * 9, 0);
    this.#spark.scale.setScalar(1.1 + 0.35 * Math.sin(beat * 47));
  }

  /** On the ground, so that everybody sees where the next potato goes. */
  #showDots(
    pivot: { x: number; z: number },
    pawn: Pawn,
    length: number,
    isHot: boolean,
  ): void {
    const edge = (pivot.x - wall.left + 0.25) / Math.max(0.2, -pawn.facingX);
    const [shown, hidden] = isHot
      ? [this.#hotDots, this.#dots]
      : [this.#dots, this.#hotDots];
    for (const dot of hidden) hidePiece(dot);
    shown.forEach((dot, index) => {
      const distance = edge + index * dotDistance;
      if (distance > length - 0.15) return hidePiece(dot);
      dot.position.set(
        pivot.x + pawn.facingX * distance,
        0.016,
        pivot.z + pawn.facingZ * distance,
      );
      dot.scale.setScalar(1);
    });
  }
}

function buildDot(dot: Thing, color: string, size: number): void {
  for (const [radius, paint, height] of [
    [size + 0.035, palette.ink, 0],
    [size, color, 0.004],
  ] as const) {
    const disc = createDisc(radius, 10);
    const decal = flat(paint, { isPulledForward: true });
    layDown(addDecal(dot, disc, decal, [0, height, 0]));
  }
}

function buildSpark(spark: Thing): void {
  for (const turn of [0, 1]) {
    const star = createCone(0.16, 0.2, 5);
    const color = flat(turn ? palette.lampLight : palette.fire);
    const part = addPart(spark, star, color, [0, turn ? -0.06 : 0.06, 0]);
    part.rotation.x = turn * Math.PI;
  }
}

/** Points along z, and turns around its origin on top of the wall. */
function buildCannon(cannon: Thing): void {
  const copper = cel("#c9772c");
  const iron = cel(palette.iron);
  const turntable = createCylinder(0.52, 0.58, 0.12, 24);
  addPart(cannon, turntable, cel(palette.slate), [0, 0.06, 0]);
  for (const side of [-1, 1]) {
    const cheek = createBox(0.1, 0.62, 0.7, 0.04);
    addPart(cannon, cheek, cel(palette.darkPlank), [side * 0.36, 0.4, 0]);
    const bolt = createCylinder(0.09, 0.09, 0.08, 8);
    const place = [side * 0.43, barrelHeight, 0] as const;
    addPart(cannon, bolt, cel(palette.acid), place).rotation.z = Math.PI / 2;
  }
  const lay = (
    radii: readonly [front: number, back: number],
    length: number,
    z: number,
    paint: ReturnType<typeof cel>,
  ) => {
    const pipe = createCylinder(...radii, length, 24);
    const part = addPart(cannon, pipe, paint, [0, barrelHeight, z]);
    part.rotation.x = Math.PI / 2;
    return part;
  };
  const length = rules.barrelLength + tailLength;
  const middle = (rules.barrelLength - tailLength) / 2;
  lay([barrelRadius * 0.94, barrelRadius], length, middle, copper);
  for (const z of [-0.3, 0.32, 0.78]) {
    lay([barrelRadius + 0.045, barrelRadius + 0.045], 0.1, z, iron);
  }
  // The mouth has been hit by a door at some point.
  const lip = rules.barrelLength - 0.05;
  lay([barrelRadius + 0.1, barrelRadius + 0.03], 0.18, lip, copper);
  const throat = createDisc(barrelRadius * 0.92, 24);
  const mouth = rules.barrelLength + 0.045;
  addDecal(cannon, throat, flat("#1c1018"), [0, barrelHeight, mouth]);
  // The gas, and a wheel to turn it on.
  const bottle = createCylinder(0.2, 0.2, 0.5, 18);
  addPart(cannon, bottle, cel(palette.red), [
    -0.14,
    barrelHeight + 0.36,
    -0.16,
  ]).rotation.x = Math.PI / 2;
  const wheel = createRing(0.13, 0.03, 6, 14);
  addPart(cannon, wheel, iron, [-0.14, barrelHeight + 0.36, -0.46]);
  // Whatever fits into the funnel gets shot.
  const funnel = createCylinder(0.3, 0.12, 0.34, 16);
  const [funnelY, funnelZ] = [barrelHeight + 0.44, 0.42];
  addPart(cannon, funnel, cel(palette.steel), [0.06, funnelY, funnelZ]);
  for (const [x, y, z] of [
    [-0.05, 0.2, 0.06],
    [0.14, 0.2, -0.06],
    [0.07, 0.31, 0.02],
  ] as const) {
    const potato = createBall(0.14, 10, 8);
    addPart(cannon, potato, cel("#b9823f"), [
      0.06 + x,
      funnelY + y,
      funnelZ + z,
    ]);
  }
}
