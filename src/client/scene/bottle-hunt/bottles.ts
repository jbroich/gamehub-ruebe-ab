import { type Bone, MathUtils, Vector3 } from "three";
import {
  type Bottle,
  bottleHunt,
  findLoad,
} from "../../../shared/minigames/bottle-hunt.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { findFlight } from "../../minigames/bottle-hunt/flat-picture.ts";
import { figureDesigns, type FigureName } from "../figures/cast.ts";
import type { Figure } from "../figures/figure.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, layDown, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { minigameScale } from "../minigame/sizes.ts";
import {
  createBlock,
  createCylinder,
  createDisc,
  createRing,
} from "../shapes/geometries.ts";

const kinds = [
  { glass: "#4f9a34", label: palette.bone, cap: palette.red },
  { glass: "#9a5a22", label: palette.acid, cap: palette.bone },
  { glass: "#3a9ab8", label: palette.bone, cap: palette.navy },
] as const;
/** From the ground to the cap. */
const bottleHeight = 0.56;
/** More than that never lie around at once. */
const mostOnGround = 48;
const fallHeight = 8;
/** Down there, a bottle is larger than in a crate, or nobody would find it. */
const groundSize = 1.45;

const crateHeight = 0.26;
const [column, row] = [0.17, 0.13];
/** In the crate first, and then on top of each other, where nobody sane would. */
const places: readonly (readonly [x: number, y: number, z: number])[] = [
  [-column, 0.06, row],
  [column, 0.06, row],
  [-column, 0.06, -row],
  [column, 0.06, -row],
  [-column, 0.06 + bottleHeight, 0],
  [column, 0.06 + bottleHeight, 0],
  [0, 0.06 + bottleHeight, 0.02],
  [-column / 2, 0.06 + 2 * bottleHeight, 0],
  [column / 2, 0.06 + 2 * bottleHeight, 0],
  [0, 0.06 + 3 * bottleHeight, 0],
];

interface Tower {
  readonly crate: Bone;
  readonly bottles: readonly Bone[];
  /** From the joint of the crown to where the crate stands. */
  readonly rise: number;
  readonly lean: Vector3;
}

/** All bottles: on the ground, in the air and on somebody's head. */
export class Bottles {
  readonly #ground: readonly { bottle: Bone; ring: Bone }[];
  readonly #towers: readonly Tower[];
  readonly #place = new Vector3();

  constructor(pieces: Pieces, cast: readonly FigureName[]) {
    this.#ground = Array.from({ length: mostOnGround }, (_, index) => ({
      bottle: pieces.add((piece) => buildBottle(piece, index)),
      ring: pieces.add((piece) => {
        const paint = flat(palette.acid, { isPulledForward: true });
        layDown(addDecal(piece, createRing(0.4, 0.05, 4, 24), paint)).scale.z =
          0.1;
        const shade = flat("#5f5769", { isPulledForward: true });
        layDown(addDecal(piece, createDisc(0.48, 24), shade, [0, -0.004, 0]));
      }),
    }));
    this.#towers = cast.map((name, position) => {
      const { crown, size } = figureDesigns[name];
      return {
        crate: pieces.add(buildCrate),
        bottles: places.map((_, index) =>
          pieces.add((piece) => buildBottle(piece, index + position)),
        ),
        rise: crown.length * size * minigameScale[name] * 0.62,
        lean: new Vector3(),
      };
    });
  }

  show(bottles: readonly Bottle[], step: number): void {
    // By their number, so that none of them changes its color while it lies.
    const slots = new Map<number, Bottle>();
    for (const bottle of bottles) {
      let slot = bottle.id % mostOnGround;
      while (slots.has(slot) && slots.size < mostOnGround) {
        slot = (slot + 1) % mostOnGround;
      }
      slots.set(slot, bottle);
    }
    this.#ground.forEach(({ bottle: joint, ring }, slot) => {
      const bottle = slots.get(slot);
      const share = bottle ? findFlight(bottle, step) : 0;
      if (!bottle || share === 0) {
        hidePiece(joint);
        hidePiece(ring);
        return;
      }
      const { x, z, id, from = { x, z } } = bottle;
      const up = bottle.from
        ? 1.6 * (1 - share) + 5 * share * (1 - share)
        : fallHeight * (1 - share ** 2);
      joint.position.set(
        from.x + (x - from.x) * share,
        up + (bottle.from ? 0.13 * groundSize * share : 0),
        from.z + (z - from.z) * share,
      );
      const isLying = bottle.from !== undefined;
      const spin = (1 - share) * 9;
      joint.rotation.set(
        isLying ? 0 : spin,
        id * 1.9,
        isLying ? Math.PI / 2 + spin : 0,
        "YXZ",
      );
      joint.scale.setScalar(groundSize);
      // Where it comes down, or where it can be picked up.
      ring.position.set(x, 0.015, z);
      ring.scale.setScalar(share < 1 ? 0.5 + 0.5 * share : 1);
    });
  }

  /** @returns where the top of a tower is, for whatever happens to it. */
  carry(
    position: number,
    pawn: Pawn,
    figure: Figure,
    { time, seconds }: { time: number; seconds: number },
  ): void {
    const tower = this.#towers[position];
    if (!tower) return;
    const load = Math.min(bottleHunt.largestLoad, findLoad(pawn));
    if (load === 0) {
      hidePiece(tower.crate);
      for (const bottle of tower.bottles) hidePiece(bottle);
      tower.lean.set(0, 0, 0);
      return;
    }
    const { lean } = tower;
    // It always wants to stay where it was, and sways a bit on its own.
    const share = 1 - Math.exp(-5 * seconds);
    const sway = 0.012 * load * Math.sin(time * 4.6 + position * 2);
    lean.x += (-pawn.velocityX * 0.03 + sway - lean.x) * share;
    lean.z += (-pawn.velocityZ * 0.03 - lean.z) * share;
    const place = figure.placeOf("crown", this.#place);
    place.y += tower.rise;
    const heading = figure.object.rotation.y;
    tower.crate.position.copy(place);
    tower.crate.rotation.set(lean.z * 0.4, heading, -lean.x * 0.4);
    tower.crate.scale.setScalar(1);
    tower.bottles.forEach((bottle, index) => {
      const spot = places[index];
      if (!spot || index >= load) return hidePiece(bottle);
      const [x, y, z] = spot;
      const [cos, sin] = [Math.cos(heading), Math.sin(heading)];
      // The higher, the further away from where it should be.
      const reach = y + 0.55 * y * y;
      bottle.position.set(
        place.x + x * cos + z * sin + lean.x * reach,
        place.y + y,
        place.z - x * sin + z * cos + lean.z * reach,
      );
      const tilt = 1 + 0.6 * y;
      bottle.rotation.set(
        MathUtils.clamp(lean.z * tilt, -0.5, 0.5),
        heading,
        MathUtils.clamp(-lean.x * tilt, -0.5, 0.5),
      );
      bottle.scale.setScalar(1);
    });
  }
}

export function buildBottle(piece: Thing, number: number): void {
  const { glass, label, cap } = kinds[number % kinds.length] ?? kinds[0];
  const body = createCylinder(0.115, 0.115, 0.32, 14);
  addPart(piece, body, cel(glass), [0, 0.16, 0]);
  const shoulder = createCylinder(0.045, 0.115, 0.1, 14);
  addPart(piece, shoulder, cel(glass), [0, 0.37, 0]);
  const neck = createCylinder(0.045, 0.045, 0.12, 10);
  addPart(piece, neck, cel(glass), [0, 0.47, 0]);
  const top = createCylinder(0.06, 0.06, 0.045, 10);
  addPart(piece, top, cel(cap), [0, 0.54, 0]);
  const paper = createCylinder(0.12, 0.12, 0.14, 14);
  addPart(piece, paper, cel(label), [0, 0.17, 0]);
}

function buildCrate(crate: Thing): void {
  const [wide, deep] = [0.74, 0.58];
  const paint = cel(palette.red);
  const ground = createBlock(wide, 0.06, deep);
  addPart(crate, ground, paint, [0, 0.03, 0]);
  for (const side of [-1, 1]) {
    const long = createBlock(wide, crateHeight, 0.05);
    addPart(crate, long, paint, [0, crateHeight / 2, (side * deep) / 2]);
    const short = createBlock(0.05, crateHeight, deep);
    addPart(crate, short, paint, [(side * wide) / 2, crateHeight / 2, 0]);
    const plate = createBlock(0.34, 0.1, 0.02);
    addPart(crate, plate, cel(palette.bone), [
      0,
      crateHeight / 2,
      side * (deep / 2 + 0.03),
    ]);
  }
}
