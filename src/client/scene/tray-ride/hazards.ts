import type { Bone, Object3D } from "three";
import {
  type Forklift,
  type Ham,
  type IceBlock,
  iceRamp,
  type IceRamp,
  placeOf,
} from "../../../shared/minigames/ice-ramp.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import {
  addDecal,
  addPart,
  addThing,
  layDown,
  type Thing,
} from "../ink/parts.ts";
import type { Pieces } from "../minigame/pieces.ts";
import { buildCrate } from "../minigame/goods.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCylinder,
  createDisc,
  createPanel,
  createRing,
} from "../shapes/geometries.ts";
import { addOnRamp, slantAt } from "./on-ramp.ts";

/** How high the ropes with the hams are, above the ice. */
const railHeight = 4.7;
/** From the rope to the middle of a ham. */
const chainLength = 3.62;

/** Everything in the way that does not move. */
export function buildHazards(hall: Object3D, ramp: IceRamp): void {
  const rails = new Set<number>();
  ramp.hazards.forEach((hazard, index) => {
    if (hazard.kind === "BLOCK") addIceBlock(hall, ramp, hazard, index);
    if (hazard.kind === "HAM") rails.add(hazard.way);
  });
  for (const way of rails) addRail(hall, ramp, way);
}

function addIceBlock(
  hall: Object3D,
  ramp: IceRamp,
  { way, x }: IceBlock,
  index: number,
): void {
  const place = addOnRamp(hall, ramp, way, x);
  const block = addThing(place, undefined, ((index * 5) % 7) * 0.06 - 0.18);
  const size = 2 * iceRamp.block;
  const height = 1.15 + (index % 3) * 0.16;
  const cube = createBox(size, height, size * 0.96, 0.07);
  addPart(block, cube, cel("#b9f0e6"), [0, height / 2, 0]);
  // A fish that has been in there for longer than anybody works here.
  addDecal(block, createDisc(0.3, 14), flat("#5b9aa8"), [
    0.05,
    height * 0.5,
    size * 0.48 + 0.004,
  ]).scale.y = 0.5;
  addDecal(block, createDisc(0.16, 3), flat("#5b9aa8"), [
    -0.34,
    height * 0.5,
    size * 0.48 + 0.004,
  ]);
  for (const [shift, long] of [
    [-0.3, 0.6],
    [-0.16, 0.36],
  ] as const) {
    layDown(
      addDecal(block, createPanel(long, 0.06), flat("#ffffff"), [
        -0.1,
        height + 0.004,
        shift,
      ]),
    );
  }
  const heap = createBall(0.34, 10, 6);
  addPart(block, heap, cel("#e6f5f0"), [size * 0.42, 0, size * 0.4]).scale.y =
    0.6;
}

/** Between two posts, with a hook for every ham. */
function addRail(hall: Object3D, ramp: IceRamp, way: number): void {
  const reach = ramp.halfWidth + 1.2;
  const rail = addThing(hall, [ramp.centerAt(way), ramp.floorAt(way), -way]);
  // Only a rope, because anything thicker would hide whoever is past it.
  const rope = createCylinder(0.045, 0.045, 2 * reach, 8);
  const part = addPart(rail, rope, cel(palette.iron), [0, railHeight, 0]);
  part.rotation.z = Math.PI / 2;
  for (const side of [-1, 1]) {
    const post = createBox(0.26, railHeight + 0.4, 0.26, 0.03);
    addPart(rail, post, cel(palette.darkOrange), [
      side * reach,
      railHeight / 2,
      0,
    ]);
  }
}

/** Fat and heavy, and frozen as hard as a rock. */
function buildHam(ham: Thing): void {
  const iron = cel(palette.iron);
  for (let link = 0; link < 9; link++) {
    const ring = createRing(0.1, 0.035, 6, 10);
    const part = addPart(ham, ring, iron, [0, -0.12 - link * 0.27, 0]);
    part.scale.y = 1.6;
    part.rotation.y = link % 2 ? Math.PI / 2 : 0;
  }
  const y = -chainLength;
  const meat = addPart(ham, createBall(0.56, 22, 16), cel("#b8402e"), [
    0,
    y,
    0,
  ]);
  meat.scale.set(0.98, 1.36, 0.92);
  const fat = addPart(ham, createBall(0.5, 20, 12), cel("#f0c9a8"), [
    0,
    y - 0.24,
    0.03,
  ]);
  fat.scale.set(1.06, 1, 1);
  const bone = createCylinder(0.09, 0.13, 0.5, 12);
  addPart(ham, bone, cel(palette.bone), [0, y + 0.9, 0]);
  addPart(ham, createBall(0.15, 12, 8), cel(palette.bone), [0, y + 1.14, 0]);
  const cut = createDisc(0.26, 18);
  addDecal(ham, cut, flat("#8c2a20"), [0.02, y + 0.26, 0.52]);
}

/** Orange, dented, and driven by somebody who has seen everything. */
function buildForklift(joint: Thing, { side, halfWidth }: Forklift): void {
  const truck = addThing(joint);
  // Built with the forks to the left, so the other side only needs a turn.
  if (side < 0) truck.rotation.y = Math.PI;
  const depth = 2 * iceRamp.forklift.halfDepth;
  const paint = cel(palette.orange);
  const iron = cel(palette.iron);
  const right = halfWidth;
  const body = 1.7;
  addPart(truck, createBox(body, 0.66, depth, 0.08), paint, [
    right - body / 2,
    0.62,
    0,
  ]);
  addPart(truck, createBox(0.6, 0.55, depth * 0.94, 0.12), iron, [
    right - 0.34,
    1.1,
    0,
  ]);
  addPart(truck, createBox(0.5, 0.14, 0.62, 0.04), cel("#7a2a20"), [
    right - 1,
    1.02,
    0,
  ]);
  for (const end of [-1, 1]) {
    const z = end * (depth / 2 - 0.08);
    for (const [at, height] of [
      [right - 0.5, 1.4],
      [right - 1.5, 1.6],
    ] as const) {
      const post = createBlock(0.08, height, 0.08);
      addPart(truck, post, iron, [at, 0.9 + height / 2 - 0.3, z]);
    }
    for (const at of [right - 0.4, right - 1.4]) {
      const wheel = createCylinder(0.31, 0.31, 0.2, 18);
      const part = addPart(truck, wheel, cel(palette.rubber), [
        at,
        0.31,
        end * (depth / 2 + 0.02),
      ]);
      part.rotation.x = Math.PI / 2;
    }
    const mast = createBlock(0.13, 2.3, 0.13);
    addPart(truck, mast, iron, [right - body - 0.14, 1.25, end * 0.36]);
    const fork = createBlock(2 * halfWidth - body - 0.2, 0.07, 0.16);
    addPart(truck, fork, cel(palette.steel), [
      -right + (2 * halfWidth - body) / 2,
      0.2,
      end * 0.3,
    ]);
  }
  addPart(truck, createBox(1.2, 0.09, depth, 0.03), paint, [
    right - 1,
    2.14,
    0,
  ]);
  // Whatever is on the forks is what stands furthest in the way.
  const load = 2 * halfWidth - body - 0.36;
  const crate = addThing(truck, [-right + load / 2, 0.86, 0]);
  buildCrate(crate, {
    halfWidth: load / 2,
    halfDepth: depth / 2,
    height: 1.2,
  });
}

/** Everything in the way that moves. */
export class HazardShow {
  readonly #ramp: IceRamp;
  readonly #hams: readonly { readonly ham: Ham; readonly joint: Bone }[];
  readonly #trucks: readonly {
    readonly forklift: Forklift;
    readonly truck: Bone;
    readonly beacon: Bone;
  }[];

  constructor(pieces: Pieces, ramp: IceRamp) {
    this.#ramp = ramp;
    this.#hams = ramp.hazards.flatMap((ham) =>
      ham.kind === "HAM" ? [{ ham, joint: pieces.add(buildHam) }] : [],
    );
    this.#trucks = ramp.hazards.flatMap((forklift) => {
      if (forklift.kind !== "FORKLIFT") return [];
      const truck = pieces.add((joint) => buildForklift(joint, forklift));
      return [{ forklift, truck, beacon: pieces.add(buildBeacon) }];
    });
  }

  /** @param step Of the own figure, because it has to get past them. */
  show(step: number): void {
    for (const { ham, joint } of this.#hams) {
      const { way, x } = ham;
      const aside = placeOf(ham, step) - x;
      joint.position.set(x, this.#ramp.floorAt(way) + railHeight, -way);
      joint.rotation.z = Math.asin(aside / chainLength);
    }
    for (const { forklift, truck, beacon } of this.#trucks) {
      const { way, side, halfWidth } = forklift;
      const x = placeOf(forklift, step);
      const floor = this.#ramp.floorAt(way);
      truck.position.set(x, floor, -way);
      truck.rotation.x = -slantAt(way);
      const isLit = step % 20 < 11;
      beacon.position.set(x + side * (halfWidth - 1), floor + 2.3, -way);
      beacon.scale.setScalar(isLit ? 1.25 : 0.8);
    }
  }
}

function buildBeacon(beacon: Thing): void {
  addPart(beacon, createCylinder(0.13, 0.15, 0.22, 14), flat(palette.fire));
}
