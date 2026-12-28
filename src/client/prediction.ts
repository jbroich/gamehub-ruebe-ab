import {
  hasFallen,
  stepsPerSecond,
  walkSpeed,
  type Input,
  type MovePawns,
  type Pawn,
} from "../shared/movement.ts";
import { differenceOf, Glide, type Motion, motionOf, moveBy } from "./glide.ts";
import { noOffset, offsetBetween, settleOffset } from "./offset.ts";
import { blendPawns } from "./playback.ts";

/** Nobody gets this far by accident, so the pawn was put somewhere else. */
const largestCorrection = 6;
/** As a cosine. Everybody who walks looks where they go, except for a moment. */
const straightAhead = 0.8;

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
  #error = noOffset;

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
    this.#before = this.#findStepBefore(step) ?? pawns;
    this.#after = pawns;
    this.#step = step;
    while (this.#step < newest) {
      const next = this.#step + 1;
      // The server repeats the last input as well if one is missing.
      input = this.#inputs.get(next) ?? input;
      this.#run(next, input);
    }
    this.#startGlides(motions, progress);
    this.#error = noOffset;
    const corrected = this.show(progress);
    if (
      !this.#glides &&
      shown &&
      corrected &&
      distanceOf(shown, corrected) < largestCorrection
    ) {
      this.#error = offsetBetween(shown, corrected);
    }
    const actual = this.#after[this.#own];
    return wasAhead && predicted && actual ? distanceOf(predicted, actual) : 0;
  }

  /**
   * Where everybody was right before a step of the server. If the page is hardly
   * ahead, that step is on the screen right now. Without the one before, all
   * pawns would seem to stand still, and get a push with every correction.
   */
  #findStepBefore(step: number): readonly Pawn[] | undefined {
    if (this.#step === step) return this.#before;
    if (this.#step === step - 1) return this.#after;
    return undefined;
  }

  /** Lets the pawn glide to where it really is. */
  settle(elapsedMs: number): void {
    for (const glide of this.#glides ?? []) glide.settle(elapsedMs / 1000);
    this.#error = settleOffset(this.#error, elapsedMs);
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

  /** Everybody after the last predicted step. */
  get pawns(): readonly Pawn[] {
    return this.#after;
  }

  /**
   * Where another pawn most likely is at the moment of the own one. Most of the
   * time, the others are shown where they really were instead.
   */
  guess(position: number, progress: number): Pawn | undefined {
    const before = this.#before[position];
    const after = this.#after[position];
    return before && after && blendPawns(before, after, progress);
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
  const { velocityX, velocityZ, facingX, facingZ } = pawn;
  const speed = Math.hypot(velocityX, velocityZ);
  const ahead = velocityX * facingX + velocityZ * facingZ;
  // Whoever slides to another side than they look was shoved and comes to rest.
  const isWalking = pawn.staggerSteps === 0 && ahead > speed * straightAhead;
  return {
    x: isWalking ? velocityX / walkSpeed : 0,
    z: isWalking ? velocityZ / walkSpeed : 0,
    jump: false,
    shove: false,
  };
}

function distanceOf(one: Pawn, other: Pawn): number {
  return Math.hypot(one.x - other.x, one.y - other.y, one.z - other.z);
}
