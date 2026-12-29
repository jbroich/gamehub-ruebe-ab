import { type Bone, Vector3 } from "three";
import { stepsPerSecond } from "../../../shared/movement.ts";
import { fallSteps } from "../../minigames/kresse-says/show.ts";
import type { Figure } from "../figures/figure.ts";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, type Thing } from "../ink/parts.ts";
import { chip, puff } from "../minigame/debris.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { Shower } from "../minigame/shower.ts";
import {
  createBall,
  createCylinder,
  createRing,
} from "../shapes/geometries.ts";

const soil = "#4a2f1e";
/** From above the picture. */
const fallHeight = 4.6;
/** So long, a bucket stays where it landed, in steps. */
const hatSteps = 26;

/** Buckets that come down upside down, and everything that was in them. */
export class Compost {
  readonly #buckets: readonly Bone[];
  readonly #shower: Shower;
  readonly #crown = new Vector3();
  /** For every bucket, whether it was already seen landing. */
  readonly #hasLanded: boolean[];

  constructor(pieces: Pieces, figureCount: number) {
    this.#buckets = Array.from({ length: figureCount }, () => {
      const bucket = pieces.add(buildBucket);
      hidePiece(bucket);
      return bucket;
    });
    this.#hasLanded = this.#buckets.map(() => false);
    this.#shower = new Shower(pieces, {
      shapes: [
        puff(0.11, soil),
        puff(0.075, "#6b4529"),
        chip(0.24, 0.12, "#8fb04a", 0.03),
        chip(0.2, 0.09, "#d9cfae", 0.03),
        puff(0.085, "#c9402a"),
      ],
      count: 66,
      gravity: 13,
      seconds: 0.95,
      lowestY: 0.03,
    });
  }

  /**
   * Has to be called once the figure is where it belongs.
   * @param age In steps since the bucket was let go. Undefined without one.
   */
  show(
    position: number,
    figure: Figure,
    age: number | undefined,
    isCalm: boolean,
  ): boolean {
    const bucket = this.#buckets[position];
    if (!bucket) return false;
    if (age === undefined || age >= fallSteps + hatSteps) {
      this.#hasLanded[position] = false;
      hidePiece(bucket);
      return false;
    }
    const crown = figure.placeOf("crown", this.#crown);
    const share = Math.min(1, age / fallSteps);
    const height = (1 - share * share) * fallHeight;
    const hatAge = Math.max(0, age - fallSteps);
    // In the end, it slides off to the side.
    const slip = Math.max(0, (hatAge - hatSteps + 8) / 8);
    bucket.position.set(
      crown.x + slip * 0.55,
      crown.y + 0.2 + height - slip * slip * 0.9,
      crown.z + 0.02,
    );
    const wobble =
      isCalm || hatAge === 0
        ? 0
        : 0.22 * Math.exp(-hatAge / 7) * Math.sin(hatAge * 1.1);
    bucket.rotation.set(0, 0, 0.12 + wobble - slip * 1.5);
    bucket.scale.setScalar(1);
    const isLanding = hatAge > 0 && !this.#hasLanded[position];
    if (!isLanding) return false;
    this.#hasLanded[position] = true;
    // Whoever opens the page later does not see it burst once more.
    if (hatAge > 6) return false;
    this.#shower.burst(crown, { count: 13, spread: 2.1, rise: 3.1 });
    return true;
  }

  advance(seconds: number): void {
    this.#shower.advance(seconds);
  }
}

/** Upside down, with a lid of soil that pretends to pour out of it. */
function buildBucket(bucket: Thing): void {
  const tin = cel(palette.steel);
  addPart(bucket, createCylinder(0.24, 0.36, 0.5, 24), tin, [0, 0.27, 0]);
  const rim = createRing(0.365, 0.028, 6, 24);
  addPart(bucket, rim, cel(palette.slate), [0, 0.03, 0]).rotation.x =
    Math.PI / 2;
  const band = createCylinder(0.3, 0.315, 0.05, 24);
  addPart(bucket, band, cel(palette.slate), [0, 0.3, 0]);
  for (const [x, y, z, size] of [
    [-0.24, -0.03, 0.2, 0.15],
    [0.02, -0.07, 0.3, 0.17],
    [0.27, -0.02, 0.16, 0.14],
    [0.12, -0.05, -0.24, 0.16],
    [-0.2, -0.05, -0.18, 0.15],
  ] as const) {
    addPart(bucket, createBall(size, 10, 7), cel(soil), [x, y, z]);
  }
}

/** For how many seconds the last bucket is already there, if it is. */
export function secondsSinceLanding(age: number): number | undefined {
  return age < Infinity && age < 60 ? age / stepsPerSecond : undefined;
}
