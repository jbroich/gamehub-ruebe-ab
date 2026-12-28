import { type Bone, Matrix4 } from "three";
import type { TeamLook } from "../../minigames/team-looks.ts";
import type { FigureName } from "../figures/cast.ts";
import type { Figure } from "../figures/figure.ts";
import { neckOf, placeOn } from "../figures/wear.ts";
import { cel } from "../ink/paint.ts";
import { addPart, type Thing } from "../ink/parts.ts";
import { createBox, createRing } from "../shapes/geometries.ts";
import { hidePiece, type Pieces } from "./pieces.ts";

const tailParts = 4;

/** Knitted at home, and it tells friend from foe in every game with teams. */
export class Scarf {
  readonly #loop: Bone;
  readonly #tail: Bone;
  readonly #name: FigureName;
  readonly #flutter = new Matrix4();

  constructor(pieces: Pieces, name: FigureName, look: TeamLook) {
    this.#name = name;
    this.#loop = pieces.add((loop) => buildLoop(loop, name, look));
    this.#tail = pieces.add((tail) => buildTail(tail, look));
    this.#loop.matrixAutoUpdate = this.#tail.matrixAutoUpdate = false;
  }

  /** @param beat Runs evenly, in seconds. */
  wear(figure: Figure, beat: number): void {
    if (!figure.object.visible) {
      for (const part of [this.#loop, this.#tail]) {
        hidePiece(part);
        part.updateMatrix();
        part.matrixWorldNeedsUpdate = true;
      }
      return;
    }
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

function buildLoop(loop: Thing, name: FigureName, look: TeamLook): void {
  const { at, radius, depth } = neckOf(name);
  for (const [y, size, color] of [
    [0.07, 1, look.main],
    [-0.08, 1.06, look.stripe],
  ] as const) {
    const ring = createRing(radius * size + 0.04, 0.105, 8, 30);
    const part = addPart(loop, ring, cel(color), [at[0], at[1] + y, at[2]]);
    part.rotation.x = Math.PI / 2;
    part.scale.y = depth;
  }
}

/** Hangs down at the back, in stripes. */
function buildTail(tail: Thing, look: TeamLook): void {
  for (let part = 0; part < tailParts; part++) {
    const color = part % 2 ? look.stripe : look.main;
    const piece = createBox(0.34, 0.24, 0.09, 0.02);
    addPart(tail, piece, cel(color), [0, -0.12 - part * 0.23, -0.06]);
  }
}
