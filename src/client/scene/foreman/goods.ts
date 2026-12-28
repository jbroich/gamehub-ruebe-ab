import { type Bone, MathUtils } from "three";
import {
  type BeltThing,
  foreman,
  type GoodsKind,
} from "../../../shared/minigames/foreman.ts";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, type Thing } from "../ink/parts.ts";
import { buildBarrel, buildCrate } from "../minigame/goods.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { createBlock, createBox } from "../shapes/geometries.ts";
import { beltEndX, container } from "./measures.ts";

/** More of a kind never fit onto the belt. */
const mostOfAKind: Record<GoodsKind, number> = {
  CRATE: 20,
  BARREL: 12,
  FRIDGE: 10,
};
const kinds = Object.keys(mostOfAKind) as GoodsKind[];
/** Things hang so far below the floor of the cabin at least. */
const ropeLength = 0.3;

/** Everything that was dropped, exactly as large as the rules say. */
export class Goods {
  readonly #pools: Record<GoodsKind, readonly Bone[]>;

  constructor(pieces: Pieces) {
    const createPool = (kind: GoodsKind, build: (piece: Thing) => void) =>
      Array.from({ length: mostOfAKind[kind] }, () => pieces.add(build));
    this.#pools = {
      CRATE: createPool("CRATE", buildCrate),
      BARREL: createPool("BARREL", buildBarrel),
      FRIDGE: createPool("FRIDGE", buildFridge),
    };
  }

  /** @param distance How far the belt has moved, because barrels roll. */
  show(things: readonly BeltThing[], distance: number, step: number): void {
    const used: Record<GoodsKind, number> = { CRATE: 0, BARREL: 0, FRIDGE: 0 };
    for (const thing of things) {
      const joint = this.#pools[thing.kind][used[thing.kind]++];
      if (joint) placeThing(joint, thing, distance, step);
    }
    for (const kind of kinds) {
      this.#pools[kind].slice(used[kind]).forEach(hidePiece);
    }
  }
}

/** What hangs below a cabin and waits. */
export function hang(joint: Bone, kind: GoodsKind, x: number, z: number): void {
  const { height } = foreman[kind === "BARREL" ? "barrel" : "crate"];
  joint.position.set(x, foreman.cabinHeight - ropeLength - height / 2, z);
  joint.rotation.set(0, kind === "BARREL" ? Math.PI / 2 : 0, 0, "YXZ");
  joint.scale.setScalar(1);
}

function placeThing(
  joint: Bone,
  { id, kind, x, y, z, height, halfWidth }: BeltThing,
  distance: number,
  step: number,
): void {
  // Behind the end of the belt, it tips over and falls into the container.
  const beyond = Math.max(0, beltEndX - x);
  const drop = Math.min(-container.filling, 1.1 * beyond ** 2);
  // Tall things hang as high as the cabin allows.
  const highest = foreman.cabinHeight - ropeLength - height;
  const isFalling = y > 0;
  const shake = isFalling && y >= highest ? Math.sin(step * 2.4) * 0.05 : 0;
  joint.position.set(x + shake, Math.min(y, highest) + height / 2 - drop, z);
  joint.scale.setScalar(MathUtils.smoothstep(x, beltEndX - 1.7, beltEndX - 1));
  const tilt = Math.min(1.2, beyond * 1.1);
  if (kind === "BARREL") {
    const turn = (-distance * (foreman.barrelSpeed - 1)) / halfWidth;
    joint.rotation.set(isFalling ? 0 : turn + id, Math.PI / 2, 0, "YXZ");
  } else joint.rotation.set(0, 0, tilt + shake, "XYZ");
}

/** Has seen better days, but nobody has ever jumped over one. */
function buildFridge(fridge: Thing): void {
  const { halfWidth, halfDepth, height } = foreman.fridge;
  const [width, depth] = [2 * halfWidth, 2 * halfDepth];
  const enamel = cel("#dfe6da");
  const body = createBox(width, height - 0.12, depth - 0.1, 0.09);
  addPart(fridge, body, enamel, [0, 0.04, -0.05]);
  const doorHeight = height - 0.16;
  // The door shows to whoever watches the belt from the side.
  const small = createBox(width - 0.04, doorHeight * 0.3, 0.12, 0.05);
  addPart(fridge, small, cel("#eef2e6"), [0, height * 0.32, halfDepth - 0.06]);
  const large = createBox(width - 0.04, doorHeight * 0.66, 0.12, 0.05);
  addPart(fridge, large, cel("#eef2e6"), [0, -height * 0.16, halfDepth - 0.06]);
  for (const [y, long] of [
    [height * 0.3, 0.24],
    [-height * 0.02, 0.42],
  ] as const) {
    const handle = createBlock(0.07, long, 0.08);
    addPart(fridge, handle, cel(palette.steel), [0.38, y, halfDepth + 0.02]);
  }
  for (const [x, y, wide, tall] of [
    [-0.36, -0.7, 0.3, 0.16],
    [-0.42, -0.5, 0.14, 0.24],
    [0.3, 0.72, 0.34, 0.1],
  ] as const) {
    const rust = createBlock(wide, tall, 0.02);
    addPart(fridge, rust, cel("#a8653a"), [x, y, halfDepth + 0.005]);
  }
  const plate = createBlock(0.34, 0.24, 0.02);
  addPart(fridge, plate, cel(palette.acid), [-0.22, 0.12, halfDepth + 0.01]);
  const magnet = createBlock(0.12, 0.12, 0.03);
  addPart(fridge, magnet, cel(palette.red), [-0.18, 0.56, halfDepth + 0.01]);
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const foot = createBlock(0.14, 0.1, 0.14);
      addPart(fridge, foot, cel(palette.rubber), [
        side * (halfWidth - 0.12),
        -height / 2 + 0.05,
        end * (halfDepth - 0.16),
      ]);
    }
  }
}
