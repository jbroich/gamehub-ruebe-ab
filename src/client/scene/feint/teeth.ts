import type { Bone } from "three";
import { feint } from "../../../shared/minigames/feint.ts";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { createBox, createCone } from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { ringFrontZ, ringHalfWidth } from "./measures.ts";

const gravity = 9;
const mouthY = 1.05;
/** Half of what lies on the boards. */
const restingY = 0.05;

interface Tooth {
  readonly joint: Bone;
  readonly speed: readonly [x: number, y: number, z: number];
  readonly spin: number;
}

/** When and where a fighter has lost teeth. */
export interface Loss {
  /** From where they fly. */
  readonly x: number;
  readonly secondsAgo: number;
  readonly count: number;
}

/** All teeth of both. Whatever flies out stays on the boards until the end. */
export class Teeth {
  readonly #teeth: readonly (readonly Tooth[])[];

  constructor(pieces: Pieces) {
    this.#teeth = [-1, 1].map((side) => {
      const { between } = createRandom(side + 9);
      return Array.from({ length: feint.teeth }, (_, index) => ({
        joint: pieces.add((tooth) => {
          // Everybody has had at least one replaced.
          const color = index === 1 ? palette.acid : palette.bone;
          const crown = createBox(0.13, 0.13, 0.09, 0.03);
          addPart(tooth, crown, cel(color), [0, 0.03, 0]);
          for (const x of [-0.035, 0.035]) {
            const root = createCone(0.03, 0.1, 8);
            const part = addPart(tooth, root, cel(color), [x, -0.07, 0]);
            part.rotation.x = Math.PI;
          }
        }),
        // Away from the blow, and most of them towards the camera.
        speed: [side * between(0.3, 1.5), between(2.2, 3.8), between(0.5, 1.7)],
        spin: between(-14, 14),
      }));
    });
  }

  /** @param losses Of both, in the order in which it happened. */
  show(losses: readonly (readonly Loss[])[]): void {
    this.#teeth.forEach((teeth, position) => {
      const flights = (losses[position] ?? []).flatMap((loss) =>
        Array.from({ length: loss.count }, () => loss),
      );
      teeth.forEach((tooth, index) => {
        const flight = flights[index];
        if (!flight || flight.secondsAgo < 0) return hidePiece(tooth.joint);
        placeTooth(tooth, flight);
      });
    });
  }
}

function placeTooth({ joint, speed, spin }: Tooth, { x, secondsAgo }: Loss) {
  const [speedX, speedY, speedZ] = speed;
  // The moment it hits the boards.
  const landing =
    (speedY + Math.sqrt(speedY ** 2 + 2 * gravity * (mouthY - restingY))) /
    gravity;
  const seconds = Math.min(secondsAgo, landing);
  const edge = ringHalfWidth - 0.2;
  joint.position.set(
    Math.min(edge, Math.max(-edge, x + speedX * seconds)),
    mouthY + speedY * seconds - (gravity / 2) * seconds ** 2,
    Math.min(ringFrontZ - 0.15, 0.45 + speedZ * seconds),
  );
  joint.rotation.set(
    secondsAgo < landing ? spin * seconds : Math.PI / 2,
    0,
    spin * seconds,
  );
  joint.scale.setScalar(1);
}
