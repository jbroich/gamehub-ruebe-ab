import { type Bone, Vector3 } from "three";
import type { Yard } from "../../../shared/minigames/potato-cannon.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { ShownYard } from "../../minigames/potato-cannon/shown-yard.ts";
import type { Figure } from "../figures/figure.ts";
import type { JointName } from "../figures/joints.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, layDown, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import type { Shower } from "../minigame/shower.ts";
import {
  createBall,
  createCutout,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";

export const mashColor = "#f3e2a0";
const mashShade = "#d9bf6c";
/** So long, somebody is covered in it. */
const stickySteps = 2.6 * stepsPerSecond;
const puddleCount = 14;

/** Where mash sticks, as if it was thrown from the front. */
const blobs: readonly {
  readonly joint: JointName;
  readonly size: number;
  /** To the front of the figure and up, in meters. */
  readonly forward: number;
  readonly up: number;
}[] = [
  { joint: "crown", size: 0.3, forward: 0.06, up: 0.04 },
  { joint: "chest", size: 0.26, forward: 0.3, up: 0.02 },
  { joint: "leftForearm", size: 0.15, forward: 0.03, up: 0 },
];

/** Mash on the ground and on whoever was in the way of a potato. */
export class Mash {
  readonly #blobs: readonly (readonly Bone[])[];
  readonly #puddles: readonly Bone[];
  readonly #splashes: Shower;
  readonly #chips: Shower;
  readonly #place = new Vector3();
  readonly #seen = new Set<string>();
  #nextPuddle = 0;

  constructor(
    pieces: Pieces,
    figureCount: number,
    { splashes, chips }: { splashes: Shower; chips: Shower },
  ) {
    this.#splashes = splashes;
    this.#chips = chips;
    this.#blobs = Array.from({ length: figureCount }, () =>
      blobs.map(({ size }, index) =>
        pieces.add((blob) => buildBlob(blob, size, index)),
      ),
    );
    this.#puddles = Array.from({ length: puddleCount }, (_, index) => {
      const puddle = pieces.add((piece) => buildPuddle(piece, index));
      hidePiece(puddle);
      return puddle;
    });
  }

  /** @returns whether somebody was hit since the last frame. */
  show({ impacts }: ShownYard): boolean {
    let isHit = false;
    for (const { id, x, y, z, age, cover } of impacts) {
      if (this.#seen.has(id)) continue;
      this.#seen.add(id);
      // Whoever comes back to the page does not get everything at once.
      if (age > 8) continue;
      const place = { x, y: y + 0.3, z };
      const drift = { x: -2.4, z: 0 };
      this.#splashes.burst(place, { count: 12, spread: 2.2, rise: 3.6, drift });
      this.#spill(x, z);
      if (cover === undefined) isHit = true;
      else {
        this.#chips.burst(place, { count: 12, spread: 2.6, rise: 4.4, drift });
      }
    }
    return isHit;
  }

  #spill(x: number, z: number): void {
    const puddle = this.#puddles[this.#nextPuddle];
    if (!puddle) return;
    puddle.position.set(x - 0.35, 0.006 + this.#nextPuddle * 0.0004, z);
    puddle.scale.setScalar(1);
    this.#nextPuddle = (this.#nextPuddle + 1) % puddleCount;
  }

  /** @param step In which this figure is shown. */
  dress(yard: Yard, figure: Figure, position: number, step: number): void {
    const joints = this.#blobs[position] ?? [];
    const hit = yard.findLatestHit(position, step);
    const age = hit ? step - hit.step : Infinity;
    joints.forEach((joint, index) => {
      const blob = blobs[index];
      if (!blob || age >= stickySteps) return hidePiece(joint);
      const { heading } = figure;
      figure.placeOf(blob.joint, this.#place);
      joint.position.set(
        this.#place.x + Math.sin(heading) * blob.forward,
        this.#place.y + blob.up - (0.12 * age) / stickySteps,
        this.#place.z + Math.cos(heading) * blob.forward,
      );
      joint.rotation.set(0, heading, 0);
      // In the end, it drips off.
      const left = Math.min(1, (3 * (stickySteps - age)) / stickySteps);
      joint.scale.set(left, left, left);
    });
  }
}

/** A dollop with drops that run down. */
function buildBlob(blob: Thing, size: number, seed: number): void {
  const mash = cel(mashColor);
  const middle = addPart(blob, createBall(size, 14, 9), mash);
  middle.scale.set(1, 0.62, 1);
  const { between } = createRandom(seed + 3);
  for (let drop = 0; drop < 5; drop++) {
    const angle = (drop / 5) * 2 * Math.PI + between(-0.3, 0.3);
    const length = size * between(0.35, 0.8);
    const part = addPart(blob, createBall(size * 0.3, 8, 6), mash, [
      Math.sin(angle) * size * 0.82,
      -length * 0.5,
      Math.cos(angle) * size * 0.82,
    ]);
    part.scale.set(1, 1.6 + between(0, 0.8), 1);
  }
}

function buildPuddle(puddle: Thing, seed: number): void {
  const { between } = createRandom(seed + 50);
  const reaches = Array.from({ length: 13 }, () => between(0.55, 1.15));
  for (const [size, color, height] of [
    [0.44, palette.ink, 0],
    [0.38, mashShade, 0.0002],
    [0.27, mashColor, 0.0004],
  ] as const) {
    const corners = reaches.map((reach, corner): FlatPoint => {
      const angle = (corner / reaches.length) * 2 * Math.PI;
      const radius = size * reach;
      return [Math.cos(angle) * radius * 1.3, Math.sin(angle) * radius];
    });
    const paint = flat(color, { isPulledForward: true });
    layDown(addDecal(puddle, createCutout(corners), paint, [0, height, 0]));
  }
}
