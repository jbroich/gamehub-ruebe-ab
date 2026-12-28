import { type Bone, Matrix4 } from "three";
import type { FigureName } from "../figures/cast.ts";
import type { Figure } from "../figures/figure.ts";
import { neckOf, placeOn } from "../figures/wear.ts";
import { cel } from "../ink/paint.ts";
import { addPart, type Thing } from "../ink/parts.ts";
import type { Pieces } from "../minigame/pieces.ts";
import { createBox, createRing } from "../shapes/geometries.ts";
import type { teamColors } from "./measures.ts";

type Colors = (typeof teamColors)[number];

const tailParts = 4;

/** Knitted at home, and the only thing that tells friend from foe. */
export class Scarf {
  readonly #loop: Bone;
  readonly #tail: Bone;
  readonly #name: FigureName;
  readonly #flutter = new Matrix4();

  constructor(pieces: Pieces, name: FigureName, colors: Colors) {
    this.#name = name;
    this.#loop = pieces.add((loop) => buildLoop(loop, name, colors));
    this.#tail = pieces.add((tail) => buildTail(tail, colors));
    this.#loop.matrixAutoUpdate = this.#tail.matrixAutoUpdate = false;
  }

  wear(figure: Figure, beat: number): void {
    placeOn(figure, "chest", this.#loop.matrix);
    this.#loop.matrixWorldNeedsUpdate = true;
    const { at, radius, depth } = neckOf(this.#name);
    const speed = Math.min(1, figure.speed / 5);
    // Whoever runs drags it along behind them.
    const lift = speed * (1.15 + 0.18 * Math.sin(beat * 19));
    this.#flutter
      .makeRotationX(lift)
      .setPosition(at[0] + radius * 0.35, at[1], at[2] - radius * depth);
    placeOn(figure, "chest", this.#tail.matrix).multiply(this.#flutter);
    this.#tail.matrixWorldNeedsUpdate = true;
  }
}

function buildLoop(loop: Thing, name: FigureName, colors: Colors): void {
  const { at, radius, depth } = neckOf(name);
  for (const [y, size, color] of [
    [0.07, 1, colors.main],
    [-0.08, 1.06, colors.stripe],
  ] as const) {
    const ring = createRing(radius * size + 0.04, 0.105, 8, 30);
    const part = addPart(loop, ring, cel(color), [at[0], at[1] + y, at[2]]);
    part.rotation.x = Math.PI / 2;
    part.scale.y = depth;
  }
}

/** Hangs down at the back, in stripes. */
function buildTail(tail: Thing, colors: Colors): void {
  for (let part = 0; part < tailParts; part++) {
    const color = part % 2 ? colors.stripe : colors.main;
    const piece = createBox(0.34, 0.24, 0.09, 0.02);
    addPart(tail, piece, cel(color), [0, -0.12 - part * 0.23, -0.06]);
  }
}
