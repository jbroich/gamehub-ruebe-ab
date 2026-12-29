import {
  closesEyes,
  countTears,
  type Cut,
  type Ending,
  onionTears,
  type OnionTearsDetails,
  type Slice,
} from "../../../shared/minigames/onion-tears.ts";
import type { Pair } from "../../../shared/minigames/duel.ts";
import { type Input, stepsPerSecond } from "../../../shared/movement.ts";
import type { Moment } from "../moment.ts";

/** In steps: how long the knife falls, stays down and goes up again. */
export const knife = { fallSteps: 5, restSteps: 5, riseSteps: 9 } as const;
/** So long, whoever was in time keeps their eyes shut, to be on the safe side. */
const shutSeconds = 0.5;

/** The slice everybody looks at. */
export interface ShownSlice {
  readonly cut: Cut;
  /** Beginning with 0. */
  readonly number: number;
  /** How it ended. Missing as long as nobody knows. */
  readonly result?: Slice | undefined;
  /** Since then. */
  readonly secondsOver: number;
}

/** From 0, as if nothing was wrong, to 3, about to cry. */
export type Stage = 0 | 1 | 2 | 3;
/** How somebody looks with no tear, with one, and with the last one before. */
const stages: readonly Stage[] = [0, 1, 3];
/** What a face shows at the moment. */
export type Look = Stage | "SHUT" | "WEEPING";

/**
 * What this page knows about a round of Zwiebeltränen, and what of that is
 * already to be seen. Knife, ring and both faces belong to `seenStep`, because
 * that is what the server compares.
 */
export class OnionWatch {
  details: OnionTearsDetails;
  #own = -1;
  /** Which slice the own eyes are closed for. The server hears of it later. */
  #closedFor = -1;
  #isDown = false;
  #latestStep = 0;
  /** What is on the screen right now. */
  #seenStep = 0;

  constructor(details: OnionTearsDetails) {
    this.details = details;
  }

  join(own: number): void {
    this.#own = own;
  }

  /** The own eyelids must not wait for an answer. */
  note(inputs: readonly Input[], step: number): void {
    const input = inputs[this.#own];
    // Prediction repeats steps, but ends with the latest one.
    if (!input || step <= this.#latestStep) return;
    this.#latestStep = step;
    const isPress = closesEyes(input) && !this.#isDown;
    this.#isDown = closesEyes(input);
    const { cut, log } = this.details;
    // The server only counts it if this slice was already to be seen.
    if (isPress && this.#seenStep >= cut.opensAt) this.#closedFor = log.length;
  }

  findSlice({ seenStep }: Moment): ShownSlice {
    this.#seenStep = seenStep;
    const { cut, log } = this.details;
    const latest = log.at(-1);
    // After the last one, nobody clears the table.
    const isShown = this.isDecided || seenStep < cut.opensAt;
    if (!latest || !isShown) {
      return { cut, number: log.length, secondsOver: 0 };
    }
    return {
      cut: latest,
      number: log.length - 1,
      result: seenStep >= latest.step ? latest : undefined,
      secondsOver: Math.max(0, seenStep - latest.step) / stepsPerSecond,
    };
  }

  /** Whether the duel is over, apart from the last tears. */
  get isDecided(): boolean {
    return this.details.winner !== undefined;
  }

  isShut(position: 0 | 1, moment: Moment): boolean {
    const { number } = this.findSlice(moment);
    if (position === this.#own && this.#closedFor === number) return true;
    const slice = this.details.log[number];
    const closedAt = (slice ?? this.details).closedAt[position];
    return closedAt >= 0 && moment.seenStep >= closedAt;
  }

  findLook(position: 0 | 1, moment: Moment): Look {
    if (moment.phase !== "PLAYING" && moment.phase !== "RANKING") return 0;
    const { result, secondsOver } = this.findSlice(moment);
    const tears = this.readTears(moment)[position];
    const { winner } = this.details;
    const isLost = winner !== undefined && winner !== position;
    if (result && (isLost || result.endings[position] === "LATE")) {
      return "WEEPING";
    }
    const stage = stages[Math.min(tears, onionTears.mostTears - 1)] ?? 3;
    if (result && secondsOver > shutSeconds) return stage;
    return this.isShut(position, moment) ? "SHUT" : stage;
  }

  readTears({ seenStep }: Moment): Pair<number> {
    return countTears(this.details.log, seenStep);
  }

  /** How far the ring is closed, from 0 to 1. Missing if there is none. */
  findRing(moment: Moment): number | undefined {
    const { cut, result } = this.findSlice(moment);
    if (moment.phase !== "PLAYING" || result) return undefined;
    const { ringAt, cutAt } = cut;
    const share = (moment.seenStep - ringAt) / (cutAt - ringAt);
    return share < 0 ? undefined : Math.min(1, share);
  }

  /** When the knife came down so far, and when it does next. */
  listCuts(moment: Moment): number[] {
    const { number, cut } = this.findSlice(moment);
    const before = this.details.log.slice(0, number).map(({ cutAt }) => cutAt);
    return [...before, cut.cutAt];
  }

  /** How somebody got through the slice that has just been cut. */
  findEnding(position: 0 | 1, moment: Moment): Ending | undefined {
    return this.findSlice(moment).result?.endings[position];
  }
}
