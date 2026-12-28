import type { Bone, Group } from "three";
import type { Stroke } from "../../../shared/minigames/smuggler-boat.ts";
import { findRing } from "../../minigames/smuggler-boat/oars.ts";
import { flat } from "../ink/paint.ts";
import { addDecal } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { createCutout, type FlatPoint } from "../shapes/geometries.ts";

/** Around the hull, with a bit of water in between. */
const halfLength = 2.3;
const halfWidth = 1.28;
/** How large the ring is when it appears. */
const largest = 1.95;
/** So long the answer to a stroke is to be seen, in steps. */
const answerSteps = 9;

const answers = { GOOD: "#8fe04a", FAIR: "#f0a02c", POOR: "#e4482e" } as const;

/**
 * Says when to pull: the yellow ring closes, and when it touches the line around
 * the boat, it is time. Then the line shows how good that was.
 */
export class TimingRing {
  readonly #line: Bone;
  readonly #ring: Bone;
  readonly #answers: Readonly<Record<Stroke["quality"], Bone>>;
  readonly #burst: Bone;

  constructor(pieces: Pieces) {
    const add = (color: string, thickness: number) =>
      pieces.add((part) => buildRing(part, color, thickness));
    this.#line = add("#f4e6c2", 0.1);
    this.#ring = add("#ffd21f", 0.24);
    this.#answers = {
      GOOD: add(answers.GOOD, 0.3),
      FAIR: add(answers.FAIR, 0.3),
      POOR: add(answers.POOR, 0.3),
    };
    this.#burst = add(answers.GOOD, 0.18);
  }

  /**
   * @param step With fractions, the one in which the own pawn is shown.
   * @param stroke The last one of whoever this ring is for.
   * @param togetherStep When the whole crew last pulled well, if ever.
   */
  show(
    { x, z }: { x: number; z: number },
    step: number,
    stroke: Stroke | undefined,
    togetherStep: number | undefined,
  ): void {
    place(this.#line, x, z, 1, 0.03);
    const left = findRing(step, stroke);
    if (left === undefined) hidePiece(this.#ring);
    else place(this.#ring, x, z, 1 + (largest - 1) * left, 0.045);

    const age = stroke ? step - stroke.step : Infinity;
    for (const quality of ["GOOD", "FAIR", "POOR"] as const) {
      const answer = this.#answers[quality];
      const isShown = quality === stroke?.quality && age < answerSteps;
      if (isShown) place(answer, x, z, 1, 0.06);
      else hidePiece(answer);
    }
    const since = togetherStep === undefined ? Infinity : step - togetherStep;
    if (since > answerSteps || since < 0) hidePiece(this.#burst);
    else place(this.#burst, x, z, 1 + since * 0.09, 0.05);
  }

  hide(): void {
    const { GOOD, FAIR, POOR } = this.#answers;
    const all = [this.#line, this.#ring, GOOD, FAIR, POOR, this.#burst];
    for (const piece of all) hidePiece(piece);
  }
}

function place(
  piece: Bone,
  x: number,
  z: number,
  scale: number,
  height: number,
): void {
  piece.position.set(x, height, z);
  piece.scale.set(scale, 1, scale);
}

function buildRing(part: Group, color: string, thickness: number): void {
  const corners = 48;
  const outlineAt = (offset: number): FlatPoint[] =>
    Array.from({ length: corners + 1 }, (_, index) => {
      const angle = (index / corners) * 2 * Math.PI;
      return [
        Math.cos(angle) * (halfLength + offset),
        Math.sin(angle) * (halfWidth + offset),
      ];
    });
  // One line around the outside and back on the inside.
  const outline = [
    ...outlineAt(thickness / 2),
    ...outlineAt(-thickness / 2).toReversed(),
  ];
  const paint = flat(color, { isPulledForward: true });
  addDecal(part, createCutout(outline), paint).rotation.x = -Math.PI / 2;
}
