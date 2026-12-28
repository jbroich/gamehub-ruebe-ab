import type { Bone } from "three";
import type { Spot, Yard } from "../../../shared/minigames/rat-race.ts";
import { flat } from "../ink/paint.ts";
import { addPart, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { createCutout, type FlatPoint } from "../shapes/geometries.ts";

/** So many of them are in the picture at once, at most. */
const mostSmells = 5;
const wispsPerSmell = 3;
const visibleWay = 16;

/** Green wisps above everything a rat would stop for. */
export class Smells {
  readonly #food: readonly Spot[];
  readonly #wisps: readonly Bone[];

  constructor(pieces: Pieces, { spots }: Yard) {
    this.#food = spots.filter(({ kind }) => kind === "FOOD");
    this.#wisps = Array.from({ length: mostSmells * wispsPerSmell }, () =>
      pieces.add(buildWisp),
    );
  }

  /** @param x Where the camera looks. `beat` counts evenly. */
  show(x: number, beat: number): void {
    const near = this.#food.filter((spot) => Math.abs(spot.x - x) < visibleWay);
    this.#wisps.forEach((wisp, index) => {
      const spot = near[Math.floor(index / wispsPerSmell)];
      if (!spot) return hidePiece(wisp);
      const number = index % wispsPerSmell;
      const age = (beat * 0.42 + number / wispsPerSmell) % 1;
      wisp.position.set(
        spot.x + (number - 1) * 0.3 + 0.08 * Math.sin(beat * 3 + number),
        0.45 + age * 0.95,
        spot.z,
      );
      wisp.scale.setScalar(0.75 * Math.sin(Math.PI * Math.min(1, age + 0.12)));
      wisp.rotation.set(-0.4, 0, 0.12 * Math.sin(beat * 4 + number * 2));
    });
  }
}

/** Drawn like in every comic: a line that cannot decide where to go. */
function buildWisp(wisp: Thing): void {
  const steps = 14;
  const points = (side: number): FlatPoint[] =>
    Array.from({ length: steps + 1 }, (_, step) => {
      const height = step / steps;
      const width = 0.055 * Math.sin(Math.PI * Math.min(1, height + 0.08));
      const x = 0.13 * Math.sin(height * 2 * Math.PI);
      return [x + side * width, (height - 0.5) * 0.85];
    });
  const outline = [...points(-1), ...points(1).toReversed()];
  addPart(wisp, createCutout(outline), flat("#a9c83c")).castShadow = false;
}
