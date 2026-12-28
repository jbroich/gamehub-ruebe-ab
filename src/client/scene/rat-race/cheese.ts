import type { Food } from "../../../shared/minigames/backyard.ts";
import type { Yard } from "../../../shared/minigames/rat-race.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, layDown, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBox,
  createCutout,
  createCylinder,
  createDisc,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { Pool } from "./pool.ts";

/** Stinking cheese, and green wisps that tell every rat where it is. */
export class CheeseShow {
  readonly #cheese: Pool<Food>;
  readonly #wisps: Pool<Food>;

  constructor(pieces: Pieces, { food }: Yard) {
    this.#cheese = new Pool(food, () => pieces.add(buildCheese));
    this.#wisps = new Pool(food, () => pieces.add(buildWisp));
  }

  /** @param beat In seconds, counts evenly. */
  show(focus: number, isGone: (meal: Food) => boolean, beat: number): void {
    this.#cheese.show(focus, (piece, meal) => {
      if (isGone(meal)) return hidePiece(piece);
      const { id, x, z } = meal;
      // It turns its wide side to the camera, and trembles a bit.
      piece.position.set(x, 0, z);
      piece.rotation.set(0, 0.35 + 0.06 * Math.sin(beat * 5 + id), 0);
    });
    this.#wisps.show(focus, (wisp, meal) => {
      if (isGone(meal)) return hidePiece(wisp);
      const { id, x, z } = meal;
      const age = (beat * 0.6 + id * 0.37) % 1;
      wisp.position.set(x + 0.05, 0.75 + age * 0.6, z);
      wisp.scale.setScalar(Math.sin(Math.PI * Math.min(1, age + 0.1)));
      wisp.rotation.set(-0.4, 0, 0.12 * Math.sin(beat * 4 + id));
    });
  }
}

function buildCheese(meal: Thing): void {
  // A plate from the pizzeria, so that it stands out from everything yellow.
  addPart(
    meal,
    createCylinder(0.62, 0.56, 0.05, 24),
    cel(palette.bone),
    [0, 0.025, 0],
  );
  layDown(
    addDecal(meal, createDisc(0.5, 24), flat(palette.rust), [0, 0.052, 0]),
  );
  layDown(
    addDecal(meal, createDisc(0.42, 24), flat(palette.bone), [0, 0.055, 0]),
  );
  const wedge: FlatPoint[] = [
    [-0.46, -0.32],
    [0.56, 0],
    [-0.46, 0.34],
  ];
  const cheese = createSlab(wedge, 0.42);
  addPart(meal, cheese, cel(palette.orange), [0, 0.06, 0]).rotation.x =
    -Math.PI / 2;
  for (const [x, z, size] of [
    [-0.22, 0.02, 0.1],
    [0.1, -0.03, 0.07],
    [-0.1, 0.19, 0.055],
    [-0.32, -0.18, 0.05],
  ] as const) {
    const hole = createDisc(size, 12);
    layDown(addDecal(meal, hole, flat("#9a4a10"), [x, 0.487, z]));
  }
  const rind = createBox(0.08, 0.44, 0.68, 0.02);
  addPart(meal, rind, cel(palette.darkRust), [-0.47, 0.27, 0.01]);
}

/** Drawn like in every comic: a line that cannot decide where to go. */
function buildWisp(wisp: Thing): void {
  const steps = 14;
  for (const shift of [-0.24, 0.24]) {
    const points = (side: number): FlatPoint[] =>
      Array.from({ length: steps + 1 }, (_, step) => {
        const height = step / steps;
        const width = 0.05 * Math.sin(Math.PI * Math.min(1, height + 0.08));
        const x = shift + 0.12 * Math.sin(height * 2 * Math.PI + shift);
        return [x + side * width, (height - 0.5) * 0.7];
      });
    const outline = [...points(-1), ...points(1).toReversed()];
    addPart(wisp, createCutout(outline), flat("#a9c83c")).castShadow = false;
  }
}
