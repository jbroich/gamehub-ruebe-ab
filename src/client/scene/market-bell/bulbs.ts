import type { Bone } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createCutout,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { bulbHeights, frameZ, postX } from "./measures.ts";

/** Two on each side. Whoever lights both of them has won. */
export class Bulbs {
  readonly #lights: readonly (readonly Bone[])[];
  readonly #sinceLit: number[][];

  constructor(pieces: Pieces) {
    this.#lights = [-1, 1].map((side) =>
      bulbHeights.map((y) => {
        const place = [side * postX, y, frameZ + 0.3] as const;
        const glass = pieces.add((bulb) => {
          addPart(bulb, createBall(0.17, 14, 10), cel("#4a5a66"));
        });
        glass.position.set(...place);
        const light = pieces.add((bulb) => {
          addPart(bulb, createCutout(createRays()), flat(palette.fire));
          addPart(bulb, createBall(0.21, 14, 10), flat(palette.lampCore));
          const shine: FlatPoint[] = [
            [-0.1, 0.02],
            [0, 0.12],
            [0.03, 0.05],
          ];
          addDecal(bulb, createCutout(shine), flat("#ffffff"), [0, 0, 0.22]);
        });
        light.position.set(place[0], place[1], place[2] + 0.02);
        return light;
      }),
    );
    this.#sinceLit = this.#lights.map((lights) => lights.map(() => 0));
  }

  show(points: readonly number[], seconds: number): void {
    this.#lights.forEach((lights, side) => {
      lights.forEach((light, index) => {
        const sinceLit = this.#sinceLit[side] ?? [];
        if (index >= (points[side] ?? 0)) {
          sinceLit[index] = 0;
          hidePiece(light);
          return;
        }
        const age = (sinceLit[index] ?? 0) + seconds;
        sinceLit[index] = age;
        light.scale.setScalar(1 + 0.7 * Math.exp(-age * 7));
      });
    });
  }
}

function createRays(): FlatPoint[] {
  const points = 9;
  return Array.from({ length: points * 2 }, (_, corner) => {
    const angle = (corner / points) * Math.PI;
    const reach = corner % 2 ? 0.25 : 0.42;
    return [Math.cos(angle) * reach, Math.sin(angle) * reach] as const;
  });
}
