import { type Bone, Vector3 } from "three";
import type { Look } from "../../minigames/onion-tears/onion-watch.ts";
import { flat } from "../ink/paint.ts";
import { addDecal, addPart } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { createBall, createDisc } from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import type { EyeFilm } from "./eye-film.ts";

const perFigure = 18;
const gravity = 5.5;

interface Drop {
  readonly joint: Bone;
  readonly eye: 0 | 1;
  readonly start: number;
  /** Where a fountain sends it. */
  readonly speed: readonly [x: number, y: number, z: number];
}

/** How many drops are in the air, and how long each one flies. */
const flights: Readonly<
  Record<Look, readonly [count: number, seconds: number]>
> = {
  0: [0, 1],
  1: [0, 1],
  2: [2, 0.9],
  3: [6, 0.7],
  SHUT: [2, 0.8],
  WEEPING: [perFigure, 0.85],
};

/** Tears that have left the face. */
export class Drops {
  readonly #drops: readonly (readonly Drop[])[];
  readonly #place = new Vector3();

  constructor(pieces: Pieces) {
    const { between } = createRandom(41);
    this.#drops = [0, 1].map(() =>
      Array.from({ length: perFigure }, (_, index): Drop => {
        const eye = index % 2 === 0 ? 0 : 1;
        const outwards = eye === 0 ? -1 : 1;
        return {
          joint: pieces.add((drop) => {
            const ball = addPart(
              drop,
              createBall(0.034, 10, 8),
              flat("#8fe3ff"),
            );
            ball.scale.y = 1.45;
            ball.castShadow = false;
            const shine = createDisc(0.011, 6);
            addDecal(drop, shine, flat("#ffffff"), [-0.01, 0.015, 0.034]);
          }),
          eye,
          start: between(0, 1),
          speed: [
            outwards * between(0.4, 1.5),
            between(1.2, 2.5),
            between(0.2, 1),
          ],
        };
      }),
    );
  }

  show(time: number, films: readonly EyeFilm[], looks: readonly Look[]): void {
    this.#drops.forEach((drops, position) => {
      const film = films[position];
      const look = looks[position] ?? 0;
      const [count, seconds] = flights[look];
      drops.forEach(({ joint, eye, start, speed }, index) => {
        if (!film || index >= count) return hidePiece(joint);
        const age = ((time / seconds + start) % 1) * seconds;
        const place = film.placeOf(eye, this.#place);
        const [x, y, z] = look === "WEEPING" ? speed : [0, 0, 0.12];
        joint.position.set(
          place.x + x * age,
          place.y - 0.05 + y * age - (gravity / 2) * age * age,
          place.z + 0.05 + z * age,
        );
        joint.rotation.z = -x * 0.5 * (1 - age / seconds);
        joint.scale.setScalar(look === "WEEPING" ? 1.25 : 0.95);
      });
    });
  }
}
