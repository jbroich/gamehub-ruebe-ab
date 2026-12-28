import {
  countCrashes,
  findGateStep,
  findNextGate,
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
 * The safe stands on the planks and they creak for so long, and only then they
 * give way or not. Until then, the news of it has long arrived.
 */
export const creakSteps = 18;
/** So long, a crash is all that everybody talks about. */
const newsSteps = 2.2 * stepsPerSecond;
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
    return this.isSafeGone(moment) ? "SHOCKED" : "CARRYING";
  }

  /** Whether the last crash was one too many, and everybody has seen it. */
  isSafeGone(moment: Moment): boolean {
    const { accusingAt, gates } = this.details;
    const isLastSeen = this.findGates(moment).length === gates.length;
    return accusingAt !== undefined && isLastSeen;
  }

  /** From 0 to 1 while the safe stands on the planks and nobody knows yet. */
  findCreak({ step }: Moment): number {
    const gate = findNextGate(step) - 1;
    if (gate < 0) return 0;
    const share = (step - findGateStep(gate)) / creakSteps;
    return share < 1 ? Math.max(0, share) : 0;
  }

  findVerdict({ step }: Moment): Verdict | undefined {
    const { verdict } = this.details;
    return verdict && step >= verdict.step ? verdict : undefined;
  }

  /** The gate that everybody has just passed, as long as that is news. */
  findLatest(moment: Moment): PassedGate | undefined {
    const latest = this.findGates(moment).at(-1);
    const isFresh = latest && moment.step < latest.step + newsSteps;
    return isFresh ? latest : undefined;
  }

  /** The same, but only if it broke. */
  findCrash(moment: Moment): PassedGate | undefined {
    const latest = this.findLatest(moment);
    return latest?.isCrash ? latest : undefined;
  }

  /** Whether the gate in front of everybody is the one that does not count. */
  isPractice({ step }: Moment): boolean {
    const { practiceSide, gates } = this.details;
    return practiceSide !== undefined && gates.length === 0 && step >= 0;
  }

  /** Where this player sees a crack, or undefined if there is nothing to see. */
  findCrack(moment: Moment): MolePrivateDetails["crack"] | undefined {
    if (this.findStage(moment) !== "CARRYING") return undefined;
    // Whoever only watches may see what everybody sees.
    const { practiceSide } = this.details;
    if (this.isPractice(moment)) return { gate: 0, side: practiceSide ?? 0 };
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
