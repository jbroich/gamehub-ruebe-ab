import type { Bone } from "three";
import type { IceRamp } from "../../../shared/minigames/ice-ramp.ts";
import { flat } from "../ink/paint.ts";
import { addPart } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { createBlock } from "../shapes/geometries.ts";
import { slantAt } from "./on-ramp.ts";

const count = 16;
/** From behind the camera to where the picture ends, in meters. */
const [behind, ahead] = [12, 22];
/** They come towards everybody, on top of how fast the gang is. */
const speed = 17;

interface Streak {
  readonly joint: Bone;
  readonly side: number;
  readonly aside: number;
  readonly height: number;
  readonly delay: number;
}

/**
 * The strokes with which every comic draws the wind. They only fly past at both
 * sides, because whatever is in the way has to stay visible.
 */
export class Wind {
  readonly #ramp: IceRamp;
  readonly #streaks: readonly Streak[];
  #travelled = 0;

  constructor(pieces: Pieces, ramp: IceRamp) {
    this.#ramp = ramp;
    this.#streaks = Array.from({ length: count }, (_, index) => ({
      joint: pieces.add((piece) => {
        const streak = createBlock(0.1, 0.05, 3.4);
        addPart(piece, streak, flat("#f2ffff")).castShadow = false;
      }),
      side: index % 2 === 0 ? 1 : -1,
      // Spread evenly, but not in rows that anybody could see.
      aside: ((index * 7) % count) / count,
      height: 0.5 + (((index * 5) % count) / count) * 2.6,
      delay: ((index * 11) % count) / count,
    }));
  }

  /** @param strength From 0, where nothing is to be seen, to 1. */
  show(focus: number, strength: number, seconds: number): void {
    this.#travelled += speed * seconds;
    const range = behind + ahead;
    for (const { joint, side, aside, height, delay } of this.#streaks) {
      // The stronger the wind, the more of them.
      const share = Math.min(1, Math.max(0, strength * 1.8 - 0.8 * delay));
      if (share < 0.05) {
        hidePiece(joint);
        continue;
      }
      const passed = (delay * range + this.#travelled + focus) % range;
      const way = focus + ahead - passed;
      const x =
        this.#ramp.centerAt(way) +
        side * this.#ramp.halfWidth * (0.82 + 0.5 * aside);
      joint.position.set(x, this.#ramp.floorAt(way) + height, -way);
      joint.rotation.set(
        -slantAt(way),
        -Math.atan(this.#ramp.leanAt(way)),
        0,
        "YXZ",
      );
      joint.scale.set(share, share, 0.4 + 0.9 * share);
    }
  }
}
