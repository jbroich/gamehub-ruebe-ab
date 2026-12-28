import { type Bone, MathUtils, Vector3 } from "three";
import type { FigureName } from "../figures/cast.ts";
import { figureDesigns } from "../figures/cast.ts";
import type { Figure } from "../figures/figure.ts";
import { cel } from "../ink/paint.ts";
import { addPart } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { createCylinder } from "../shapes/geometries.ts";

/** From the fist over the shoulder, and from there to the safe. */
const [handParts, freeParts] = [1, 5];
const thickness = 0.045;
/** How far a rope hangs down that nobody pulls at. */
const sag = 0.62;

/** Everybody has a rope of their own. Whoever does not pull lets it hang. */
export class Ropes {
  readonly #ropes: readonly (readonly Bone[])[];
  /** From 0, slack, to 1, tight. */
  readonly #tension: number[];
  readonly #shoulders: readonly number[];
  readonly #points = Array.from(
    { length: handParts + freeParts + 1 },
    () => new Vector3(),
  );
  readonly #ahead = new Vector3();

  constructor(pieces: Pieces, cast: readonly FigureName[]) {
    this.#ropes = cast.map(() =>
      Array.from({ length: handParts + freeParts }, () =>
        pieces.add((part) => {
          const rod = createCylinder(thickness, thickness, 1, 7);
          const laid = addPart(part, rod, cel("#d9b36c"), [0, 0, 0.5]);
          laid.rotation.x = Math.PI / 2;
        }),
      ),
    );
    this.#tension = cast.map(() => 0);
    this.#shoulders = cast.map((name) => figureDesigns[name].shoulder[1]);
  }

  hide(position: number): void {
    for (const part of this.#ropes[position] ?? []) hidePiece(part);
  }

  /** @param hook Where it is tied to the safe. */
  show(
    position: number,
    figure: Figure,
    hook: readonly [x: number, y: number, z: number],
    isPulling: boolean,
    seconds: number,
  ): void {
    const parts = this.#ropes[position];
    const [hand, shoulder, ...others] = this.#points;
    if (!parts || !hand || !shoulder) return;
    const before = this.#tension[position] ?? 0;
    const tension = MathUtils.damp(before, isPulling ? 1 : 0, 12, seconds);
    this.#tension[position] = tension;
    figure.rig.jointOf("rightFist").getWorldPosition(hand);
    const size = figure.object.scale.y;
    shoulder.set(
      figure.position.x + 0.1 * size,
      (this.#shoulders[position] ?? 1.2) * size + 0.08,
      figure.position.z - 0.05,
    );
    const end = this.#ahead.set(...hook);
    others.forEach((point, index) => {
      const share = (index + 1) / freeParts;
      point.lerpVectors(shoulder, end, share);
      point.y -= (1 - tension) * sag * 4 * share * (1 - share);
      point.y = Math.max(thickness, point.y);
    });
    parts.forEach((part, index) => {
      const [from, to] = [this.#points[index], this.#points[index + 1]];
      if (!from || !to) return;
      part.position.copy(from);
      // The pieces lie directly in the scene, so this turns their z axis to it.
      part.lookAt(to);
      part.scale.set(1, 1, from.distanceTo(to) + 0.01);
    });
  }
}
