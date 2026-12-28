import type { Bone } from "three";
import { flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { createBall, createDisc } from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { crateTopY, crateZ } from "./measures.ts";

const puffCount = 12;
const cloudSeconds = 1.3;

/** What a stink bomb does as soon as somebody opens the crate. */
export class Puffs {
  readonly #puffs: readonly {
    joint: Bone;
    way: readonly [x: number, y: number, z: number];
    size: number;
  }[];

  constructor(pieces: Pieces) {
    const { between } = createRandom(31);
    this.#puffs = Array.from({ length: puffCount }, (_, index) => ({
      joint: pieces.add((puff) => {
        const color = index % 2 ? "#8cc43a" : "#6f9e2c";
        const ball = createBall(0.2, 12, 9);
        addPart(puff, ball, flat(color)).castShadow = false;
        const shine = createDisc(0.07, 10);
        addDecal(puff, shine, flat(palette.neonGreen), [-0.05, 0.06, 0.2]);
      }),
      way: [between(-1.5, 1.5), between(0.2, 1.4), between(-0.3, 0.8)],
      size: between(0.7, 1.5),
    }));
  }

  /** @param seconds Since it went off. Missing if there was none. */
  show(seconds: number | undefined): void {
    for (const { joint, way, size } of this.#puffs) {
      const share = (seconds ?? -1) / cloudSeconds;
      if (share < 0 || share >= 1) {
        hidePiece(joint);
        continue;
      }
      const spread = Math.sqrt(share);
      joint.position.set(
        way[0] * spread,
        crateTopY - 0.2 + way[1] * spread,
        crateZ + way[2] * spread,
      );
      joint.scale.setScalar(size * Math.sin(Math.PI * Math.sqrt(share)));
    }
  }
}
