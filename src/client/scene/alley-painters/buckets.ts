import { type Bone, Vector3 } from "three";
import {
  alleyPainters as rules,
  findEmptySteps,
} from "../../../shared/minigames/alley-painters.ts";
import type { Pawn } from "../../../shared/movement.ts";
import type { Figure } from "../figures/figure.ts";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, type Thing } from "../ink/parts.ts";
import type { Pieces } from "../minigame/pieces.ts";
import { createCylinder, createRing } from "../shapes/geometries.ts";

const height = 0.4;
/** From the hand to the bottom. */
const hang = 0.52;
/** For so many steps, a bucket flies around with whoever empties it. */
const pourSteps = 12;

interface Bucket {
  readonly tin: Bone;
  readonly paint: Bone;
  swing: number;
}

/** Everybody holds one in their right hand, and one sees how full it is. */
export class Buckets {
  readonly #buckets: readonly Bucket[];
  readonly #hand = new Vector3();
  readonly #up = new Vector3();

  constructor(pieces: Pieces, colors: readonly string[]) {
    this.#buckets = colors.map((color) => ({
      tin: pieces.add((piece) => buildBucket(piece, color)),
      paint: pieces.add((piece) => {
        const surface = createCylinder(0.2, 0.17, 0.05, 18);
        addPart(piece, surface, cel(color));
      }),
      swing: 0,
    }));
  }

  /** Once the figure is where it belongs. */
  show(
    position: number,
    figure: Figure,
    pawn: Pawn,
    { time, seconds }: { time: number; seconds: number },
  ): void {
    const bucket = this.#buckets[position];
    if (!bucket) return;
    const { tin, paint } = bucket;
    const empty = findEmptySteps(pawn);
    const speed = Math.hypot(pawn.velocityX, pawn.velocityZ);
    // It lags behind, and never hangs still while somebody runs.
    const goal = 0.055 * speed + 0.13 * Math.sin(time * 11) * (speed / 5);
    bucket.swing += (goal - bucket.swing) * (1 - Math.exp(-9 * seconds));
    const since = rules.refillSteps - empty;
    const isPouring = empty > 0 && since < pourSteps;
    const pour = isPouring ? Math.sin((Math.PI * since) / pourSteps) : 0;
    const lean = bucket.swing - 2.1 * pour;
    const hand = figure.placeOf("rightHand", this.#hand);
    const heading = figure.object.rotation.y;
    tin.position.copy(hand);
    tin.rotation.set(lean, heading, 0, "YXZ");
    tin.scale.setScalar(1);
    // The paint inside stays level enough, and rises until the bucket is full.
    const full = Math.max(0, 1 - Math.max(0, empty) / rules.refillSteps);
    paint.rotation.copy(tin.rotation);
    this.#up.set(0, -hang + 0.06 + (height - 0.12) * full, 0);
    paint.position.copy(this.#up.applyEuler(tin.rotation)).add(hand);
    paint.scale.setScalar(full > 0.04 ? 0.86 + 0.14 * full : 0);
  }
}

function buildBucket(bucket: Thing, color: string): void {
  const steel = cel(palette.steel);
  const wall = createCylinder(0.235, 0.18, height, 18);
  addPart(bucket, wall, steel, [0, height / 2 - hang, 0]);
  // Paint has run down on the outside, so everybody knows whose it is.
  const band = createCylinder(0.234, 0.212, 0.2, 18);
  const run = addPart(bucket, band, cel(color), [0, height - 0.13 - hang, 0]);
  run.scale.set(1.03, 1, 1.03);
  const inside = createCylinder(0.2, 0.2, 0.02, 18);
  addPart(bucket, inside, cel(palette.iron), [0, height - 0.005 - hang, 0]);
  const rim = createRing(0.235, 0.022, 6, 20);
  addPart(bucket, rim, steel, [0, height - hang, 0]).rotation.x = Math.PI / 2;
  const handle = createRing(0.21, 0.018, 5, 20);
  addPart(bucket, handle, cel(palette.iron), [
    0,
    height - hang + 0.02,
    0,
  ]).scale.y = 0.75;
}
