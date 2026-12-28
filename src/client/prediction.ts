import {
  hasFallen,
  stepsPerSecond,
  walkSpeed,
  type Input,
  type MovePawns,
  type Pawn,
} from "../shared/movement.ts";
import { differenceOf, Glide, type Motion, motionOf, moveBy } from "./glide.ts";
import { blendPawns } from "./playback.ts";

/** After this time, only a third of a correction is still visible. */
const correctionMs = 100;
/** In meters per second. A bit faster than a shove, the most common reason. */
const fastestCorrection = 12;
/** Nobody gets this far by accident, so the pawn was put somewhere else. */
const largestCorrection = 6;
/** Below a millimeter, nothing is left to correct. */
const smallestCorrection = 0.001;

interface VisibleMotion {
  readonly place: Motion;
  /** Per second. */
  readonly speed: Motion;
}

/** What the player of another pawn most likely wants in the next step. */
export type GuessInput = (pawn: Pawn) => Input;

/**
 * Shows the own pawn where the server will have it once the inputs arrive. That
 * way it reacts at once, no matter how slow the connection is.
 *
 * If a game knows how to guess what the others do, all pawns are shown like
 * that. Vehicles need it: two who sit on the same one must not see it in two
 * places, and whoever rams somebody has to see them where they are.
 */
export class Prediction {
  readonly #own: number;
  readonly #move: MovePawns;
  readonly #guessInput: GuessInput;
  /** By position, only if everybody is shown. */
  #glides: readonly Glide[] | undefined;
  /** Inputs the server did not confirm yet, by their steps. */
  readonly #inputs = new Map<number, Input>();
  /** The last two steps, to blend between them. */
  #before: readonly Pawn[] = [];
  #after: readonly Pawn[] = [];
  #step = 0;
  /** From where the pawn is to where it is still shown. */
  #error = { x: 0, y: 0, z: 0 };

  constructor(own: number, move: MovePawns, guessInput?: GuessInput) {
    this.#own = own;
    this.#move = move;
    this.#guessInput = guessInput ?? guessWalk;
    this.#glides = guessInput && [];
  }

  /** The last predicted step. */
  get step(): number {
    return this.#step;
  }

  predict(step: number, input: Input): void {
    this.#inputs.set(step, input);
    this.#run(step, input);
  }

  /**
   * Starts over from what the server says and repeats everything it does not
   * know yet. `progress` is how much of the last step is visible right now.
   * Returns by how many meters the prediction was wrong.
   */
  correct(step: number, pawns: readonly Pawn[], progress: number): number {
    const shown = this.show(progress);
    const motions = this.#findMotions(progress);
    const predicted = this.#after[this.#own];
    const wasAhead = this.#step >= step;
    const newest = Math.max(step, this.#step);
    let input = this.#inputs.get(step);
    for (const known of this.#inputs.keys()) {
      if (known <= step) this.#inputs.delete(known);
    }
    this.#before = this.#after = pawns;
    this.#step = step;
    while (this.#step < newest) {
      const next = this.#step + 1;
      // The server repeats the last input as well if one is missing.
      input = this.#inputs.get(next) ?? input;
      this.#run(next, input);
    }
    this.#startGlides(motions, progress);
    this.#error = { x: 0, y: 0, z: 0 };
    const corrected = this.show(progress);
    if (
      !this.#glides &&
      shown &&
      corrected &&
      distanceOf(shown, corrected) < largestCorrection
    ) {
      this.#error = {
        x: shown.x - corrected.x,
        y: shown.y - corrected.y,
        z: shown.z - corrected.z,
      };
    }
    const actual = this.#after[this.#own];
    return wasAhead && predicted && actual ? distanceOf(predicted, actual) : 0;
  }

  /** Lets the pawn glide to where it really is. */
  settle(elapsedMs: number): void {
    for (const glide of this.#glides ?? []) glide.settle(elapsedMs / 1000);
    const { x, y, z } = this.#error;
    const distance = Math.hypot(x, y, z);
    const reach = (fastestCorrection * elapsedMs) / 1000;
    const share =
      distance < smallestCorrection
        ? 0
        : Math.max(1 - reach / distance, Math.exp(-elapsedMs / correctionMs));
    this.#error = { x: x * share, y: y * share, z: z * share };
  }

  /** The own pawn, as soon as the server said where it is. */
  show(progress: number): Pawn | undefined {
    const before = this.#before[this.#own];
    const after = this.#after[this.#own];
    if (!before || !after) return undefined;
    const pawn = blendPawns(before, after, progress);
    if (this.#glides) {
      return moveBy(pawn, this.#glides[this.#own]?.offset ?? []);
    }
    const y = pawn.y + this.#error.y;
    return {
      ...pawn,
      x: pawn.x + this.#error.x,
      // A correction must not look as if the pawn fell off.
      y: hasFallen(pawn) ? y : Math.max(0, y),
      z: pawn.z + this.#error.z,
    };
  }

  /**
   * All pawns at the same moment as the own one. Undefined if that is not how
   * this game is shown, or if there is no own pawn.
   */
  showAll(progress: number): Pawn[] | undefined {
    if (!this.#glides || !this.#after[this.#own]) return undefined;
    return this.#after.map((after, position) => {
      const before = this.#before[position] ?? after;
      const pawn = blendPawns(before, after, progress);
      return moveBy(pawn, this.#glides?.[position]?.offset ?? []);
    });
  }

  /** Where everybody is shown and how fast that changes, per second. */
  #findMotions(progress: number): VisibleMotion[] {
    if (!this.#glides) return [];
    return this.#after.map((after, position) => {
      const before = this.#before[position] ?? after;
      const { offset = [], speed = [] } = this.#glides?.[position] ?? {};
      const motion = motionOf(blendPawns(before, after, progress));
      const step = differenceOf(motionOf(after), motionOf(before));
      return {
        place: motion.map((value, index) => value + (offset[index] ?? 0)),
        speed: step.map(
          (value, index) => value * stepsPerSecond + (speed[index] ?? 0),
        ),
      };
    });
  }

  /** From where everybody was shown just now to where they really are. */
  #startGlides(shown: readonly VisibleMotion[], progress: number): void {
    if (!this.#glides) return;
    this.#glides = shown.map(() => new Glide());
    this.#findMotions(progress).forEach((actual, position) => {
      const before = shown[position];
      if (!before) return;
      this.#glides?.[position]?.start(
        differenceOf(before.place, actual.place),
        before.speed.map((value, index) => value - (actual.speed[index] ?? 0)),
      );
    });
  }

  #run(step: number, input: Input | undefined): void {
    const inputs = this.#after.map((pawn) => this.#guessInput(pawn));
    if (input) inputs[this.#own] = input;
    this.#before = this.#after;
    this.#after = this.#move(this.#after, inputs, step);
    this.#step = step;
  }
}

/** Most likely, the others keep walking in the same direction. */
function guessWalk(pawn: Pawn): Input {
  const isStaggering = pawn.staggerSteps > 0;
  return {
    x: isStaggering ? 0 : pawn.velocityX / walkSpeed,
    z: isStaggering ? 0 : pawn.velocityZ / walkSpeed,
    jump: false,
    shove: false,
  };
}

function distanceOf(one: Pawn, other: Pawn): number {
  return Math.hypot(one.x - other.x, one.y - other.y, one.z - other.z);
}
