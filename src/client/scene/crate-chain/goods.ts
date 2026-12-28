import type { Bone } from "three";
import {
  type GoodsKind,
  goodsKinds,
} from "../../../shared/minigames/crate-chain.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import { buildCrate } from "../minigame/goods.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createDisc,
  createRing,
  createSlab,
} from "../shapes/geometries.ts";

/** How far something reaches down from its middle, in meters. */
export const goodsReach: Readonly<Record<GoodsKind, number>> = {
  CRATE: 0.25,
  MELON: 0.29,
  FISH: 0.2,
};
/** Enough for both trucks, and for everything that is on its way. */
const poolSizes: Readonly<Record<GoodsKind, number>> = {
  CRATE: 36,
  MELON: 36,
  FISH: 26,
};

const builders: Readonly<Record<GoodsKind, (piece: Thing) => void>> = {
  CRATE: (crate) =>
    buildCrate(crate, { halfWidth: 0.27, halfDepth: 0.27, height: 0.5 }),
  MELON: buildMelon,
  FISH: buildFish,
};

/** Everything that both teams throw around, wherever it is right now. */
export class GoodsStock {
  readonly #pools: Readonly<Record<GoodsKind, readonly Bone[]>>;
  readonly #used: Record<GoodsKind, number> = { CRATE: 0, MELON: 0, FISH: 0 };

  constructor(pieces: Pieces) {
    const createPool = (kind: GoodsKind) =>
      Array.from({ length: poolSizes[kind] }, () => pieces.add(builders[kind]));
    this.#pools = {
      CRATE: createPool("CRATE"),
      MELON: createPool("MELON"),
      FISH: createPool("FISH"),
    };
  }

  /** Has to be called before anything is taken for a frame. */
  putAllBack(): void {
    for (const kind of goodsKinds) {
      this.#used[kind] = 0;
      for (const joint of this.#pools[kind]) hidePiece(joint);
    }
  }

  /** The joint of something that is visible in this frame. */
  take(kind: GoodsKind): Bone | undefined {
    const joint = this.#pools[kind][this.#used[kind]++];
    joint?.scale.setScalar(1);
    joint?.rotation.set(0, 0, 0);
    return joint;
  }
}

function buildMelon(melon: Thing): void {
  const radius = 0.28;
  const body = addPart(melon, createBall(radius, 20, 14), cel("#7fae3c"));
  body.scale.set(1, 1.08, 1);
  for (let stripe = 0; stripe < 4; stripe++) {
    const ring = createRing(radius * 0.99, 0.028, 5, 22);
    const part = addPart(melon, ring, cel("#3d6b22"));
    part.rotation.y = (stripe * Math.PI) / 4;
    part.scale.set(1, 1.08, 1);
  }
  const stalk = createBall(0.045, 8, 6);
  addPart(melon, stalk, cel("#6d5426"), [0, radius * 1.08, 0]);
}

/** Lies along x, with its head to the right. Still offended. */
function buildFish(fish: Thing): void {
  const body = addPart(fish, createBall(0.22, 18, 12), cel("#7d9fac"));
  body.scale.set(1.75, 0.95, 0.62);
  const belly = addPart(
    fish,
    createBall(0.2, 16, 10),
    cel("#dbe7df"),
    [0.02, -0.045, 0],
  );
  belly.scale.set(1.6, 0.8, 0.6);
  const tail = createSlab(
    [
      [0, 0.05],
      [-0.26, 0.22],
      [-0.2, 0],
      [-0.26, -0.22],
      [0, -0.05],
    ],
    0.05,
  );
  addPart(fish, tail, cel("#5d7f8e"), [-0.32, 0, -0.025]);
  const fin = createSlab(
    [
      [-0.16, 0],
      [0.14, 0],
      [-0.08, 0.16],
    ],
    0.04,
  );
  addPart(fish, fin, cel("#5d7f8e"), [0, 0.17, -0.02]);
  for (const side of [-1, 1]) {
    for (const [radius, color, layer] of [
      [0.052, palette.ink, 0],
      [0.038, palette.bone, 0.004],
      [0.017, palette.ink, 0.008],
    ] as const) {
      const eye = createDisc(radius, 12);
      const place = [0.24, 0.05, side * (0.108 + layer)] as const;
      const part = addDecal(fish, eye, flat(color), place);
      part.rotation.y = side < 0 ? Math.PI : 0.45;
    }
  }
}
