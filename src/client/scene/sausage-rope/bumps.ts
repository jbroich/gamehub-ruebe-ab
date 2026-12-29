import { type Bone, Matrix4, Quaternion, Vector3 } from "three";
import { figureDesigns, type FigureName } from "../figures/cast.ts";
import type { Figure } from "../figures/figure.ts";
import { placeOn } from "../figures/wear.ts";
import { cel, flat } from "../ink/paint.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { createBall, createPanel } from "../shapes/geometries.ts";

/** Nobody has room for more on their head. */
const mostBumps = 4;
/** In the coordinates of the design, around where the hair begins. */
const spots = [
  [-0.24, 0.02, 0.2, 1],
  [0.27, -0.02, 0.17, 0.9],
  [0.02, -0.05, 0.36, 0.8],
  [-0.05, 0.05, -0.24, 1.1],
] as const;
/** So long a new one needs to come out, in seconds. */
const growing = 0.5;

/** What the evening leaves on everybody's head. */
export class Bumps {
  readonly #heads: readonly {
    readonly name: FigureName;
    readonly joints: readonly Bone[];
    /** Since when each of them is there. */
    readonly ages: number[];
  }[];
  readonly #matrix = new Matrix4();
  readonly #spot = new Matrix4();
  readonly #size = new Vector3();
  readonly #turn = new Quaternion();

  constructor(pieces: Pieces, cast: readonly FigureName[]) {
    this.#heads = cast.map((name) => ({
      name,
      joints: spots.map((_, index) =>
        pieces.add((piece) => buildBump(piece, index)),
      ),
      ages: spots.map(() => Infinity),
    }));
  }

  /** Has to be called once the figure is where it belongs. */
  show(figure: Figure, position: number, count: number, seconds: number): void {
    const head = this.#heads[position];
    if (!head) return;
    const { at } = figureDesigns[head.name].crown;
    head.joints.forEach((joint, index) => {
      const spot = spots[index];
      if (!spot || index >= Math.min(mostBumps, count)) {
        head.ages[index] = 0;
        return hidePiece(joint);
      }
      const age = (head.ages[index] ?? 0) + seconds;
      head.ages[index] = age;
      const [x, y, z, size] = spot;
      const share = Math.min(1, age / growing);
      // It overshoots a bit, as in every comic.
      const swelling = size * share * (1 + 0.5 * Math.sin(Math.PI * share));
      placeOn(figure, "crown", this.#matrix);
      this.#spot.makeTranslation(at[0] + x, at[1] + y, at[2] + z);
      this.#matrix.multiply(this.#spot);
      this.#matrix.decompose(joint.position, this.#turn, this.#size);
      joint.quaternion.copy(this.#turn);
      joint.scale.copy(this.#size).multiplyScalar(Math.max(0.001, swelling));
    });
  }
}

function buildBump(piece: Thing, index: number): void {
  const ball = createBall(0.24, 14, 10);
  addPart(piece, ball, cel("#ff5a4a")).scale.y = 1.25;
  const tip = createBall(0.1, 10, 8);
  addPart(piece, tip, cel("#ffb0a0"), [0, 0.24, 0.05]);
  if (index % 2) return;
  const plaster = flat("#ffe6b0", { isPulledForward: true });
  for (const turn of [0.7, -0.7]) {
    const strip = createPanel(0.34, 0.1);
    const part = addDecal(piece, strip, plaster, [0, 0.04, 0.25]);
    part.rotation.z = turn;
  }
}
