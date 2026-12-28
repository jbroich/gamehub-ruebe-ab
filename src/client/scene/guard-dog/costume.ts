import { type Bone, Matrix4, type Object3D, Vector3 } from "three";
import { figureDesigns, type FigureName } from "../figures/cast.ts";
import type { Figure } from "../figures/figure.ts";
import type { JointName } from "../figures/joints.ts";
import { neckOf, placeOn } from "../figures/wear.ts";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, addThing, type Thing } from "../ink/parts.ts";
import type { Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBox,
  createCone,
  createCylinder,
  createDisc,
  createSlab,
  createTube,
  type FlatPoint,
} from "../shapes/geometries.ts";

/**
 * Where everything goes that turns a vegetable into a dog. In the coordinates of
 * the design, so nobody has to do anything about it once the figure moves.
 */
interface Fitting {
  /** Next to the middle of the head, height and forward. */
  readonly ear: readonly [x: number, y: number, z: number];
  readonly earSize: number;
  /** How far ears stand off, because not everybody has a head to lie on. */
  readonly earTilt: number;
  readonly nose: readonly [y: number, z: number];
  readonly tail: readonly [y: number, z: number];
}

const fittings: Readonly<Record<FigureName, Fitting>> = {
  KNARZ: {
    ear: [0.3, 2.02, 0.05],
    earSize: 1.5,
    earTilt: 1,
    nose: [1.27, 0.83],
    tail: [0.85, -0.68],
  },
  ZUNDER: {
    ear: [0.36, 2.72, 0.02],
    earSize: 1.3,
    earTilt: 0.5,
    nose: [2.06, 0.43],
    tail: [1.1, -0.24],
  },
  BARON: {
    ear: [0.3, 2.74, 0.05],
    earSize: 1.3,
    earTilt: 0.45,
    nose: [2.08, 0.41],
    tail: [1.1, -0.5],
  },
  SPLITTER: {
    ear: [0.27, 2.78, 0.02],
    earSize: 1.25,
    earTilt: 0.42,
    nose: [2.36, 0.34],
    tail: [1.16, -0.22],
  },
  LOCKE: {
    ear: [0.5, 2.5, 0.1],
    earSize: 1.45,
    earTilt: 0.6,
    nose: [1.5, 0.57],
    tail: [0.72, -0.44],
  },
  KOLBEN: {
    ear: [0.34, 2.74, 0.05],
    earSize: 1.3,
    earTilt: 0.5,
    nose: [2.1, 0.49],
    tail: [1.1, -0.42],
  },
};

const fur = "#6e3f1c";
const darkFur = "#3f2412";

interface Worn {
  readonly piece: Bone;
  readonly joint: JointName;
}

/** Ears, a nose on a rubber band, a tail and a collar with spikes. */
export class Costume {
  readonly #worn: readonly Worn[];
  readonly #ears: readonly Bone[];
  readonly #tail: Bone;
  readonly #fitting: Fitting;
  readonly #wag = new Matrix4();
  readonly #place = new Matrix4();

  constructor(pieces: Pieces, name: FigureName) {
    const fitting = fittings[name];
    this.#fitting = fitting;
    const add = (build: (piece: Thing) => void, joint: JointName): Worn => ({
      piece: pieces.add(build),
      joint,
    });
    this.#ears = [-1, 1].map((side) =>
      pieces.add((ear) => buildEar(ear, side, fitting.earSize)),
    );
    this.#tail = pieces.add(buildTail);
    this.#worn = [
      add((nose) => buildNose(nose, fitting, name), "chest"),
      add((collar) => buildCollar(collar, name), "chest"),
    ];
    // Where they are does not follow from a place and an angle, see `wear`.
    for (const piece of [
      ...this.#ears,
      this.#tail,
      ...this.#worn.map(({ piece }) => piece),
    ]) {
      piece.matrixAutoUpdate = false;
    }
  }

  /**
   * @param excitement From 0 to 1, how much of a dog somebody feels like.
   * @param beat In seconds, for whatever never keeps still.
   */
  wear(figure: Figure, excitement: number, beat: number): void {
    for (const { piece, joint } of this.#worn) {
      placeOn(figure, joint, piece.matrix);
      piece.matrixWorldNeedsUpdate = true;
    }
    const { ear, earTilt, tail } = this.#fitting;
    const speed = Math.min(1, figure.speed / 5);
    this.#ears.forEach((piece, index) => {
      const side = index * 2 - 1;
      // They flap at every step, and fly back at full speed.
      const flap = speed * 0.42 * Math.sin(beat * 17 + index) + speed * 0.35;
      this.#place
        .makeRotationZ(side * (earTilt + flap * 0.6))
        .premultiply(this.#wag.makeRotationX(-speed * 0.35 + flap * 0.2))
        .setPosition(side * ear[0], ear[1], ear[2]);
      placeOn(figure, "chest", piece.matrix).multiply(this.#place);
      piece.matrixWorldNeedsUpdate = true;
    });
    const wag = (0.2 + 0.75 * excitement) * Math.sin(beat * 15);
    this.#place.makeRotationY(wag).setPosition(0, tail[0], tail[1]);
    placeOn(figure, "hips", this.#tail.matrix).multiply(this.#place);
    this.#tail.matrixWorldNeedsUpdate = true;
  }
}

/** Hangs down from its upper edge, folded once like that of every good mutt. */
function buildEar(ear: Object3D, side: number, size: number): void {
  const outline: readonly FlatPoint[] = [
    [-0.1, 0.04],
    [0.1, 0.06],
    [0.2, -0.14],
    [0.24, -0.4],
    [0.14, -0.62],
    [-0.02, -0.66],
    [-0.15, -0.5],
    [-0.18, -0.24],
  ];
  const cut = (points: readonly FlatPoint[], share: number) =>
    points.map(([x, y]): FlatPoint => [
      side * x * size * share,
      (y * share - (1 - share) * 0.28) * size,
    ]);
  addPart(ear, createSlab(cut(outline, 1), 0.09), cel(fur), [0, 0, -0.045]);
  const inside = createSlab(cut(outline, 0.6), 0.02);
  addPart(ear, inside, cel("#c98a63"), [0, 0, 0.045]);
}

function buildNose(
  nose: Object3D,
  { nose: [y, z] }: Fitting,
  name: FigureName,
): void {
  const size = name === "KNARZ" ? 1.3 : 1;
  const ball = addPart(nose, createBall(0.115 * size, 16, 11), cel("#1b1420"), [
    centerOf(name, y),
    y,
    z,
  ]);
  ball.scale.set(1.2, 0.9, 0.9);
  // Everybody can see that it is held by a rubber band.
  const reach = Math.abs(z) * 0.98;
  const wide = widthOf(name, y) * 1.03;
  const band = Array.from({ length: 15 }, (_, index) => {
    const angle = ((index / 14) * 2 - 1) * Math.PI * 0.94;
    return new Vector3(
      centerOf(name, y) + Math.sin(angle) * wide,
      y + 0.1 * (1 - Math.cos(angle)) * 0.5,
      Math.cos(angle) * reach,
    );
  });
  const shape = { radius: 0.014, segments: 40, sides: 5 };
  addPart(nose, createTube(band, shape), cel(palette.bone));
}

function buildCollar(collar: Object3D, name: FigureName): void {
  const { radius, depth, at } = neckOf(name);
  const strap = addThing(collar, at);
  strap.scale.z = depth;
  const leather = createCylinder(radius + 0.05, radius + 0.05, 0.16, 28);
  addPart(strap, leather, cel(palette.red));
  const spikeCount = Math.round(radius * 22);
  for (let spike = 0; spike < spikeCount; spike++) {
    const angle = (spike / spikeCount) * 2 * Math.PI;
    const place = new Vector3(Math.sin(angle), 0, Math.cos(angle));
    const cone = createCone(0.042, 0.13, 7);
    const part = addPart(
      strap,
      cone,
      cel(palette.bone),
      place
        .clone()
        .multiplyScalar(radius + 0.1)
        .toArray(),
    );
    part.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), place);
  }
  const tag = createCylinder(0.1, 0.1, 0.03, 16);
  addPart(strap, tag, cel(palette.acid), [0, -0.16, radius + 0.08]).rotation.x =
    Math.PI / 2;
  const hole = createDisc(0.03, 10);
  addPart(strap, hole, cel(palette.ink), [0, -0.13, radius + 0.1]);
}

/** Begins at the back and points up. Somebody has lost the original. */
function buildTail(tail: Object3D): void {
  const path = [
    [0, 0, 0.05],
    [0, 0.05, -0.22],
    [0, 0.24, -0.42],
    [0, 0.52, -0.46],
  ].map(([x = 0, y = 0, z = 0]) => new Vector3(x, y, z));
  const shape = { radius: 0.085, segments: 12, sides: 8 };
  addPart(tail, createTube(path, shape), cel(fur));
  addPart(tail, createBall(0.115, 10, 8), cel(darkFur), [0, 0.56, -0.46]);
  addPart(tail, createBox(0.2, 0.2, 0.05, 0.02), cel(darkFur), [0, 0, 0.03]);
}

function centerOf(name: FigureName, height: number): number {
  return figureDesigns[name].body.bendAt(height)[0];
}

/** How wide somebody is at this height, roughly. */
function widthOf(name: FigureName, height: number): number {
  const { profile } = figureDesigns[name].body;
  const above = profile.findIndex(([, y]) => y >= height);
  const [toRadius = 0, toY = 0] = profile[above] ?? [];
  const [fromRadius = 0, fromY = 0] = profile[above - 1] ?? [];
  const share = (height - fromY) / Math.max(0.01, toY - fromY);
  return fromRadius + (toRadius - fromRadius) * share;
}
