import type { Bone } from "three";
import {
  blackMarket,
  type Good,
  goods,
} from "../../../shared/minigames/black-market.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCone,
  createCutout,
  createCylinder,
  createDisc,
  createRing,
  createSlab,
} from "../shapes/geometries.ts";

/** As many of the same kind as one crate can hold. */
const mostAtOnce = Math.max(
  ...blackMarket.crates.map(({ shown, hidden }) => shown + hidden),
);

/** Where something is, and how it is turned. */
export interface WarePlace {
  readonly good: Good;
  readonly position: readonly [x: number, y: number, z: number];
  readonly turn: number;
  readonly tilt: number;
  readonly size: number;
}

/** Everything that may be in a crate, larger than life. */
export class Wares {
  readonly #pools: ReadonlyMap<Good, readonly Bone[]>;

  constructor(pieces: Pieces) {
    this.#pools = new Map(
      (Object.keys(goods) as Good[]).map((good) => [
        good,
        Array.from({ length: mostAtOnce }, () => pieces.add(builders[good])),
      ]),
    );
  }

  show(places: readonly WarePlace[]): void {
    for (const [good, joints] of this.#pools) {
      const used = places.filter((place) => place.good === good);
      joints.forEach((joint, index) => {
        const place = used[index];
        if (!place) return hidePiece(joint);
        joint.position.set(...place.position);
        joint.rotation.set(0, place.turn, place.tilt);
        joint.scale.setScalar(place.size);
      });
    }
  }
}

/** Each is about half a meter large and built around its center. */
const builders: Readonly<Record<Good, (ware: Thing) => void>> = {
  GOLD(ware) {
    const bar = createSlab(
      [
        [-0.32, -0.13],
        [0.32, -0.13],
        [0.24, 0.13],
        [-0.24, 0.13],
      ],
      0.24,
    );
    addPart(ware, bar, cel(palette.acid), [0, 0, -0.12]);
    const stamp = createBlock(0.24, 0.07, 0.012);
    addDecal(ware, stamp, flat("#b98a10"), [0, 0, 0.13]);
  },
  SILVER(ware) {
    const silver = cel("#c3d2d6");
    const handle = createBox(0.075, 0.5, 0.045, 0.02);
    addPart(ware, handle, silver, [0, -0.12, 0]);
    const bowl = addPart(ware, createBall(0.16, 18, 12), silver, [0, 0.26, 0]);
    bowl.scale.set(1, 1.3, 0.42);
    const shine = addDecal(
      ware,
      createDisc(0.09, 16),
      flat("#8fa3a8"),
      [0.01, 0.27, 0.072],
    );
    shine.scale.y = 1.35;
  },
  TRUFFLE(ware) {
    const skin = cel("#5d3f34");
    for (const [x, y, z, radius] of [
      [0, 0, 0, 0.24],
      [0.17, 0.09, 0.03, 0.16],
      [-0.16, 0.07, 0.04, 0.15],
      [0.03, 0.18, -0.03, 0.15],
    ] as const) {
      addPart(ware, createBall(radius, 12, 9), skin, [x, y, z]);
    }
    for (const [x, y] of [
      [-0.09, 0.02],
      [0.08, -0.08],
      [0.02, 0.1],
    ] as const) {
      addDecal(ware, createDisc(0.028, 8), flat("#2c1c18"), [x, y, 0.245]);
    }
  },
  SOUP(ware) {
    const can = createCylinder(0.19, 0.19, 0.46, 22);
    addPart(ware, can, cel(palette.red));
    const label = createCylinder(0.196, 0.196, 0.2, 22);
    addPart(ware, label, cel(palette.bone), [0, -0.02, 0]);
    for (const y of [-0.225, 0.225]) {
      const rim = createCylinder(0.205, 0.205, 0.035, 22);
      addPart(ware, rim, cel(palette.steel), [0, y, 0]);
    }
    addDecal(ware, createDisc(0.06, 14), flat(palette.red), [0, -0.02, 0.2]);
  },
  SHOE(ware) {
    const leather = cel("#8a5a34");
    addPart(ware, createBox(0.24, 0.4, 0.22, 0.05), leather, [-0.12, 0.09, 0]);
    addPart(ware, createBox(0.5, 0.2, 0.23, 0.07), leather, [0.02, -0.1, 0]);
    addPart(
      ware,
      createBox(0.54, 0.075, 0.25, 0.02),
      cel("#2a2530"),
      [0.02, -0.21, 0],
    );
    for (const y of [0.02, 0.12, 0.22]) {
      const lace = createBlock(0.12, 0.028, 0.012);
      addDecal(ware, lace, flat(palette.bone), [-0.06, y, 0.115]);
    }
    // The toes have been out for years.
    const hole = addDecal(
      ware,
      createDisc(0.05, 10),
      flat(palette.ink),
      [0.18, -0.1, 0.118],
    );
    hole.scale.x = 1.4;
  },
  FISH(ware) {
    const scales = cel("#86aca6");
    const body = addPart(ware, createBall(0.2, 20, 12), scales, [0.04, 0, 0]);
    body.scale.set(1.45, 0.85, 0.5);
    const tail = createCutout([
      [-0.2, 0],
      [-0.4, 0.2],
      [-0.36, 0],
      [-0.4, -0.2],
    ]);
    addPart(ware, tail, cel("#6f9490"));
    for (const turn of [-0.8, 0.8]) {
      const stroke = createBlock(0.09, 0.022, 0.012);
      const place = [0.2, 0.035, 0.088] as const;
      addDecal(ware, stroke, flat(palette.ink), place).rotation.z = turn;
    }
    for (const x of [-0.12, -0.03]) {
      const gill = createBlock(0.02, 0.17, 0.012);
      addDecal(ware, gill, flat("#4f7470"), [x, 0, 0.1]);
    }
  },
  RAT(ware) {
    const fur = cel("#7f707d");
    const body = addPart(ware, createBall(0.2, 18, 12), fur, [-0.05, 0, 0]);
    body.scale.set(1.3, 0.95, 0.95);
    const snout = createCone(0.13, 0.26, 14);
    addPart(ware, snout, fur, [0.29, -0.02, 0]).rotation.z = -Math.PI / 2;
    addPart(ware, createBall(0.032, 8, 6), cel("#d98a86"), [0.42, -0.02, 0]);
    for (const z of [-0.1, 0.1]) {
      const ear = createCylinder(0.075, 0.075, 0.025, 14);
      addPart(ware, ear, cel("#d98a86"), [0.13, 0.19, z]).rotation.x =
        Math.PI / 2;
    }
    addDecal(
      ware,
      createDisc(0.026, 8),
      flat(palette.acid),
      [0.2, 0.06, 0.155],
    );
    const tail = createRing(0.15, 0.022, 6, 14);
    addPart(ware, tail, cel("#d98a86"), [-0.36, 0.08, 0]);
  },
  STINK_BOMB(ware) {
    addPart(ware, createBall(0.24, 20, 14), cel("#453c4e"), [0, -0.04, 0]);
    addPart(
      ware,
      createCylinder(0.08, 0.08, 0.1, 14),
      cel(palette.slate),
      [0.06, 0.2, 0],
    ).rotation.z = -0.3;
    const fuse = createCylinder(0.018, 0.018, 0.18, 6);
    addPart(ware, fuse, cel(palette.bone), [0.13, 0.32, 0]).rotation.z = -0.6;
    addDecal(
      ware,
      createDisc(0.055, 9),
      flat(palette.fire),
      [0.19, 0.41, 0.02],
    );
    addDecal(
      ware,
      createDisc(0.125, 18),
      flat(palette.neonGreen),
      [0, -0.04, 0.238],
    );
    // Dead eyes and no mouth: nobody needs to read to understand that.
    for (const side of [-1, 1]) {
      for (const turn of [-0.8, 0.8]) {
        const stroke = createBlock(0.07, 0.02, 0.012);
        const place = [side * 0.052, -0.02, 0.246] as const;
        addDecal(ware, stroke, flat(palette.ink), place).rotation.z = turn;
      }
    }
  },
};
