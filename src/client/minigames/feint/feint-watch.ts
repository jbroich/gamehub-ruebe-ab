import type { Pair } from "../../../shared/minigames/duel.ts";
import {
  feint,
  type FeintDetails,
  type FeintExchange,
  type FeintMove,
  type FeintPrivateDetails,
  type FeintStanding,
  findChoosingSteps,
  isLastBite,
  readStandings,
} from "../../../shared/minigames/feint.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { Moment } from "../moment.ts";
import { type Choreography, choreograph, sceneSpeed } from "./choreography.ts";

/** What everybody sees at the moment of an exchange. */
export interface Scene {
  readonly exchange: FeintExchange;
  readonly choreography: Choreography;
  /** Since both moves became visible, in time with the choreography. */
  readonly seconds: number;
}

/**
 * What this page knows about a round of Finte, and what of that is already to be
 * seen. The scene, the flat picture and the cards all ask here, so that no tooth
 * is gone on a card before it flies.
 */
export class FeintWatch {
  details: FeintDetails;
  privateDetails: FeintPrivateDetails;
  #choreographed: { exchange: FeintExchange; result: Choreography } | undefined;

  constructor(details: FeintDetails, privateDetails: FeintPrivateDetails = {}) {
    this.details = details;
    this.privateDetails = privateDetails;
  }

  /** The last exchange, as long as anybody still moves because of it. */
  findScene({ seenStep }: Moment): Scene | undefined {
    const exchange = this.details.log.findLast(({ step }) => step <= seenStep);
    if (!exchange) return undefined;
    const steps = seenStep - exchange.step;
    if (steps >= feint.showSteps) return undefined;
    const seconds = (steps / stepsPerSecond) * sceneSpeed;
    if (this.#choreographed?.exchange.step !== exchange.step) {
      this.#choreographed = { exchange, result: choreograph(exchange) };
    }
    return { exchange, choreography: this.#choreographed.result, seconds };
  }

  /** What this player has chosen, until everybody can see it. */
  findOwnChoice(own: 0 | 1, { seenStep }: Moment): FeintMove | undefined {
    const latest = this.details.log.at(-1);
    // The server already waits for the next one, but the page has not shown it.
    if (!latest || latest.step <= seenStep) return this.privateDetails.choice;
    const move = latest.moves[own];
    return move === "NOTHING" ? undefined : move;
  }

  /** How both are doing. Teeth are only gone once the blow has landed. */
  readStandings(moment: Moment): Pair<FeintStanding> {
    const { log } = this.details;
    const scene = this.findScene(moment);
    if (!scene) return readStandings(log, moment.seenStep);
    const before = readStandings(log, scene.exchange.step - 1);
    const after = readStandings(log, scene.exchange.step);
    const { impacts } = scene.choreography;
    const hasLanded = (position: number) =>
      impacts.every(
        ({ target, loss, at }) =>
          target !== position || loss === 0 || at <= scene.seconds,
      );
    const isOver = impacts.every(({ at }) => at + 0.2 <= scene.seconds);
    const settle = (position: 0 | 1): FeintStanding => ({
      teeth: (hasLanded(position) ? after : before)[position].teeth,
      strengths: (isOver ? after : before)[position].strengths,
    });
    return [settle(0), settle(1)];
  }

  /** How much of the time to choose is left, from 1 to 0. */
  findTimeLeft({ phase, step }: Moment): number | undefined {
    if (phase !== "PLAYING" || this.isDecided) return undefined;
    const { opensAt, log } = this.details;
    if (step < opensAt) return undefined;
    // Not `closesAt`: that comes earlier once both have chosen, which the page
    // hears of too late to show it without a jump.
    const left = 1 - (step - opensAt) / findChoosingSteps(log.length);
    return Math.max(0, left);
  }

  /** Whether there will not be another exchange. */
  get isDecided(): boolean {
    return this.details.winner !== undefined;
  }

  /** Whether the next blow may be the last one, once everybody has seen why. */
  isLastBite(moment: Moment): boolean {
    const { log } = this.details;
    const scene = this.findScene(moment);
    if (scene && !this.hasLanded(scene)) return false;
    return isLastBite(log.filter(({ step }) => step <= moment.seenStep));
  }

  /** Whether everything has been seen, so that somebody may talk about it. */
  hasLanded({ choreography, seconds }: Scene): boolean {
    const last = choreography.impacts.at(-1)?.at ?? awkwardAt;
    return seconds >= last + 0.15;
  }
}

/** When everybody understands that nobody hits anybody. */
const awkwardAt = 0.4;
