import { type Bone, Vector3 } from "three";
import { flat } from "../ink/paint.ts";
import { addPart } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { createTube } from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { onionRadius, tableY } from "./measures.ts";

const wispCount = 12;
const wayUp = 0.62;

/** What rises from the onion and goes straight into the eyes of both. */
export class Fumes {
  readonly #wisps: readonly {
    joint: Bone;
    side: number;
    start: number;
    height: number;
    depth: number;
  }[];

  constructor(pieces: Pieces) {
    const { between } = createRandom(23);
    this.#wisps = Array.from({ length: wispCount }, (_, index) => {
      const color = index % 3 ? "#d8e86a" : "#b7d24a";
      const points = [-0.17, -0.06, 0.06, 0.17].map(
        (x, point) => new Vector3(x, point % 2 ? 0.045 : -0.045, 0),
      );
      const shape = createTube(points, {
        radius: 0.022,
        segments: 14,
        sides: 6,
      });
      return {
        joint: pieces.add((wisp) => {
          addPart(wisp, shape, flat(color)).castShadow = false;
        }),
        side: index % 2 ? 1 : -1,
        start: between(0, 1),
        height: between(0.2, 0.62),
        depth: between(0.05, 0.4),
      };
    });
  }

  /** @param strength From 0 for none to 1 for all of them. */
  show(time: number, strength: number, isCalm: boolean): void {
    this.#wisps.forEach(({ joint, side, start, height, depth }, index) => {
      if (index >= strength * wispCount) return hidePiece(joint);
      const share = isCalm ? start : (start + time * 0.55) % 1;
      joint.position.set(
        side * (0.08 + wayUp * share),
        tableY + 1.5 * onionRadius + height * share + 0.18,
        depth,
      );
      joint.rotation.z = side * (0.75 - 0.5 * share);
      // Thin at both ends of its way.
      joint.scale.setScalar(
        1.15 * Math.sin(Math.PI * Math.min(1, share + 0.06)),
      );
    });
  }
}
