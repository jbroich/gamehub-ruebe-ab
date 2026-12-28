import { type Bone, Matrix4 } from "three";
import { Body } from "../figures/body.ts";
import { figureDesigns, type FigureName } from "../figures/cast.ts";
import type { Figure } from "../figures/figure.ts";
import { placeOn } from "../figures/wear.ts";
import { cel, flat } from "../ink/paint.ts";
import { addDecal, addPart, addThing, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createCone,
  createCylinder,
  createDisc,
  createRing,
} from "../shapes/geometries.ts";

const pink = "#ef8fa0";
const claw = "#efe4c8";
const black = "#17121c";

/** What a mole looks like once nobody has to be fooled anymore. */
export class Disguise {
  readonly #mask: Bone;
  readonly #paws: readonly Bone[];

  constructor(pieces: Pieces, name: FigureName) {
    this.#mask = pieces.add((mask) => buildMask(mask, name));
    this.#paws = [-1, 1].map(() => pieces.add(buildPaw));
    for (const joint of [this.#mask, ...this.#paws]) {
      joint.matrixAutoUpdate = false;
    }
    this.hide();
  }

  hide(): void {
    for (const joint of [this.#mask, ...this.#paws]) {
      hidePiece(joint);
      joint.updateMatrix();
      joint.matrixWorldNeedsUpdate = true;
    }
  }

  /** @param size From 0 to 1, while it pops up. */
  wear(figure: Figure, size: number): void {
    if (size <= 0) return this.hide();
    placeOn(figure, "chest", this.#mask.matrix);
    this.#mask.matrixWorldNeedsUpdate = true;
    this.#paws.forEach((paw, index) => {
      const hand = figure.rig.jointOf(index === 0 ? "leftFist" : "rightFist");
      hand.updateWorldMatrix(true, false);
      paw.matrix.copy(hand.matrixWorld).multiply(growTo(size));
      paw.matrixWorldNeedsUpdate = true;
    });
  }
}

const growth = new Matrix4();

function growTo(size: number): Matrix4 {
  return growth.makeScale(size, size, size);
}

/** Dark glasses, because it is used to the night, and a nose like a star. */
function buildMask(mask: Thing, name: FigureName): void {
  const { body: shape, face } = figureDesigns[name];
  const body = new Body(shape);
  const nose = body.frontAt(0, face.at - 0.12 * face.height, 0.02);
  const size = Math.min(1.25, face.width / 0.75);
  const snout = addThing(mask, [nose.x, nose.y, nose.z]);
  snout.scale.setScalar(size);
  const cone = createCone(0.15, 0.36, 16);
  addPart(snout, cone, cel("#4b3b3a"), [0, 0, 0.12]).rotation.x = Math.PI / 2;
  addPart(snout, createBall(0.1, 14, 10), cel(pink), [0, 0, 0.3]);
  for (let ray = 0; ray < 9; ray++) {
    const angle = (ray / 9) * Math.PI * 2;
    const finger = createCone(0.035, 0.17, 6);
    const place = [
      0.13 * Math.sin(angle),
      0.13 * Math.cos(angle),
      0.3,
    ] as const;
    addPart(snout, finger, cel(pink), place).rotation.z = -angle;
  }
  for (const side of [-1, 1]) {
    const x = side * 0.2 * face.width;
    const eye = body.frontAt(x, face.at + 0.06 * face.height, 0.05);
    const glass = addThing(mask, [eye.x, eye.y, eye.z + 0.04]);
    glass.scale.setScalar(size);
    const lens = createCylinder(0.15, 0.15, 0.06, 20);
    addPart(glass, lens, cel(black)).rotation.x = Math.PI / 2;
    addPart(
      glass,
      createRing(0.155, 0.025, 6, 22),
      cel("#c9a227"),
      [0, 0, 0.03],
    );
    const shine = createDisc(0.035, 10);
    addDecal(glass, shine, flat(claw), [-0.05, 0.06, 0.034]);
  }
}

/** For digging, and for nothing else. */
function buildPaw(paw: Thing): void {
  addPart(paw, createBall(0.17, 12, 9), cel(pink)).scale.set(1.15, 0.85, 1);
  for (const finger of [-1.5, -0.5, 0.5, 1.5]) {
    const nail = createCone(0.05, 0.3, 7);
    const place = [finger * 0.095, -0.2, 0.05] as const;
    const part = addPart(paw, nail, cel(claw), place);
    part.rotation.x = Math.PI;
    part.rotation.y = finger * 0.1;
  }
}
