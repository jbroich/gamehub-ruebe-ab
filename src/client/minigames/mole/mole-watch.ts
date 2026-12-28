import {
  countCrashes,
  mole,
  type MoleDetails,
  type MolePrivateDetails,
  type PassedGate,
  readAccused,
  readPull,
  type Side,
  type Verdict,
} from "../../../shared/minigames/mole.ts";
import { type Input, stepsPerSecond } from "../../../shared/movement.ts";
import type { Moment } from "../moment.ts";

/**
 * Rotten planks creak for so long before they give way. Until then, the news of it
 * has arrived.
 */
export const creakSteps = 8;
/** So long, a crash is all that everybody talks about. */
const newsSteps = 2 * stepsPerSecond;
/** Everybody can read their note, then it is folded again. */
const readingSteps = 3.4 * stepsPerSecond;

export type Stage = "WAITING" | "CARRYING" | "SHOCKED" | "ACCUSING" | "OVER";

/** What a page knows about the round, and when it may show that. */
export class MoleWatch {
  details: MoleDetails;
  /** Missing if this page only watches. */
  privateDetails: MolePrivateDetails | undefined;
  #own = -1;
  #latestStep = 0;
  #isUnfolding = false;

  constructor(details: MoleDetails, privateDetails?: MolePrivateDetails) {
    this.details = details;
    this.privateDetails = privateDetails;
  }

  update(details: MoleDetails, privateDetails?: MolePrivateDetails): void {
    this.details = details;
    this.privateDetails = privateDetails;
  }

  join(own: number): void {
    this.#own = own;
  }

  /** Nobody but this page has to know who looks at their note. */
  note(inputs: readonly Input[], step: number): void {
    // Prediction repeats steps, but ends with the latest one.
    if (step < this.#latestStep) return;
    this.#latestStep = step;
    this.#isUnfolding = (inputs[this.#own]?.z ?? 0) < 0;
  }

  /** The gates everybody has seen the outcome of. */
  findGates({ step }: Moment): readonly PassedGate[] {
    return this.details.gates.filter((gate) => step >= gate.step + creakSteps);
  }

  countCrashes(moment: Moment): number {
    return countCrashes(this.findGates(moment));
  }

  findStage(moment: Moment): Stage {
    if (moment.phase === "EXPLAINING" || moment.phase === "COUNTDOWN") {
      return "WAITING";
    }
    if (this.findVerdict(moment)) return "OVER";
    const { accusingAt = Infinity } = this.details;
    if (moment.step >= accusingAt) return "ACCUSING";
    const isGone = this.countCrashes(moment) >= mole.mostCrashes;
    return isGone ? "SHOCKED" : "CARRYING";
  }

  findVerdict({ step }: Moment): Verdict | undefined {
    const { verdict } = this.details;
    return verdict && step >= verdict.step ? verdict : undefined;
  }

  /** The gate that has just broken, as long as that is news. */
  findCrash(moment: Moment): PassedGate | undefined {
    const latest = this.findGates(moment).at(-1);
    const isFresh = latest && moment.step < latest.step + newsSteps;
    return isFresh && latest.isCrash ? latest : undefined;
  }

  /** Where this player sees a crack, or undefined if there is nothing to see. */
  findCrack(moment: Moment): MolePrivateDetails["crack"] | undefined {
    if (this.findStage(moment) !== "CARRYING") return undefined;
    const crack = this.privateDetails?.crack;
    // What has just been passed is not worth looking at anymore.
    const isPassed = crack && crack.gate < this.details.gates.length;
    return isPassed ? undefined : crack;
  }

  isNoteOpen(moment: Moment): boolean {
    if (!this.privateDetails) return false;
    return moment.step < readingSteps || this.#isUnfolding;
  }

  findPull(position: number, moment: Moment): Side {
    const pawn = moment.pawns[position];
    const isCarrying = this.findStage(moment) === "CARRYING";
    return pawn && isCarrying ? readPull(pawn) : 0;
  }

  /** Whom somebody points at, or -1. */
  findAccused(position: number, moment: Moment): number {
    const stage = this.findStage(moment);
    if (stage === "OVER") {
      return this.findVerdict(moment)?.accused[position] ?? -1;
    }
    const pawn = moment.pawns[position];
    return pawn && stage === "ACCUSING" ? readAccused(pawn) : -1;
  }

  countFingers(position: number, moment: Moment): number {
    return moment.pawns.filter(
      (_, other) => this.findAccused(other, moment) === position,
    ).length;
  }

  /** From 1 to 0, as long as everybody may still change their mind. */
  findTimeLeft({ step }: Moment): number {
    const { accusingAt = step } = this.details;
    const left = 1 - (step - accusingAt) / mole.accusingSteps;
    return Math.min(1, Math.max(0, left));
  }

  isMole(position: number, moment: Moment): boolean {
    return this.findVerdict(moment)?.moles.includes(position) ?? false;
  }
}
