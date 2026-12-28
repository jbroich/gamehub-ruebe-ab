import type { Feedback } from "../minigames/frame/feedback.ts";
import type { Happening } from "../minigames/minigame.ts";
import * as answers from "./effects/answers.ts";
import type { Speaker } from "./speaker.ts";

const happeningSounds = {
  TAKE: answers.taken,
  BRING: answers.brought,
  HIT: answers.struck,
  LOSE: answers.lost,
  WARN: answers.warning,
} as const satisfies Record<Happening["kind"], unknown>;

/** Everybody else is much quieter, because there are up to five of them. */
const othersVolume = 0.32;
/** Things that nobody has done are meant for everybody. */
const everybodysVolume = 0.7;
/** Several of the others at once must not become a noise of its own. */
const shortestGapMs = 90;
/** Three points sound higher than one, but nobody has to count them. */
const highestPitch = 1.5;

/** Everything that has to be recorded before the game begins. */
export const feedbackDesigns = Object.values(answers);

/** Lets everybody hear what the frame has just noticed. */
export class FeedbackListener {
  readonly #speaker: Speaker;
  readonly #own: number;
  readonly #findPan: (position: number) => number;
  #heardOthersAt = -Infinity;
  /** How many points have come in a row, and when the last ones did. */
  #streak = 0;
  #scoredAt = -Infinity;

  constructor(options: {
    speaker: Speaker;
    /** The position of the own pawn, or -1. */
    own: number;
    /** From where somebody is to be heard, by their position. */
    findPan: (position: number) => number;
  }) {
    this.#speaker = options.speaker;
    this.#own = options.own;
    this.#findPan = options.findPan;
  }

  /** Has to be called for every frame. */
  hear({ happenings, ownHits, changes, now }: Feedback): void {
    for (const happening of happenings) {
      const { kind, position } = happening;
      // Whoever lands a hit wants to hear it as much as whoever takes it.
      if (ownHits.has(happening)) this.#speaker.play(happeningSounds[kind]);
      else this.#play(happeningSounds[kind], position, now);
    }
    for (const { isGain, isOwn, position, difference } of changes) {
      const design = isGain ? answers.point : answers.pointLost;
      if (!isOwn) {
        this.#play(design, position, now);
        continue;
      }
      // One after the other gets higher, so that a good run sounds like one.
      this.#streak = now - this.#scoredAt < 1200 ? this.#streak + 1 : 0;
      this.#scoredAt = now;
      const size = Math.log2(1 + Math.abs(difference)) / 14;
      const pitch = Math.min(highestPitch, 0.94 + size + this.#streak * 0.06);
      this.#speaker.play(design, { pitch: isGain ? pitch : 1 });
    }
  }

  #play(
    design: (typeof feedbackDesigns)[number],
    position: number | undefined,
    now: number,
  ): void {
    if (position === this.#own && position >= 0) {
      return this.#speaker.play(design);
    }
    if (now - this.#heardOthersAt < shortestGapMs) return;
    this.#heardOthersAt = now;
    const isNobody = position === undefined;
    this.#speaker.play(design, {
      volume: isNobody ? everybodysVolume : othersVolume,
      pan: isNobody ? 0 : this.#findPan(position),
    });
  }
}
