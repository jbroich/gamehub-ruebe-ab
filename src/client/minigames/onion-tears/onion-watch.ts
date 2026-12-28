import {
  countTissues,
  type Ending,
  onionTears,
  type OnionResult,
  type OnionTearsDetails,
  type OnionTearsPrivateDetails,
  type Pair,
  type Stage,
} from "../../../shared/minigames/onion-tears.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { Moment } from "../moment.ts";

/** In steps: how long the knife falls, stays down and goes up again. */
export const knife = { fallSteps: 5, restSteps: 3, riseSteps: 7 } as const;

/** The onion everybody looks at. */
export interface Onion {
  /** When the knife came down, and when it does next. */
  readonly cuts: readonly number[];
  /** How it ended. Missing as long as both hold out. */
  readonly result?: OnionResult | undefined;
  /** Since then. */
  readonly secondsOver: number;
}

/** What a face shows at the moment. */
export type Look = Stage | "SHUT" | "WEEPING";

/**
 * What this page knows about a round of Zwiebeltränen, and what of that is
 * already to be seen. The scene, the flat picture and the cards all ask here.
 */
export class OnionWatch {
  details: OnionTearsDetails;
  /** Missing for whoever only watches. */
  privateDetails: OnionTearsPrivateDetails | undefined;
  /** The own eyes at the end of every onion, by its number. */
  readonly #burns = new Map<number, number>();

  constructor(
    details: OnionTearsDetails,
    privateDetails?: OnionTearsPrivateDetails,
  ) {
    this.details = details;
    this.update(details, privateDetails);
  }

  update(
    details: OnionTearsDetails,
    privateDetails?: OnionTearsPrivateDetails,
  ): void {
    this.details = details;
    this.privateDetails = privateDetails;
    if (privateDetails) {
      this.#burns.set(details.log.length, privateDetails.burn);
    }
  }

  /**
   * How bad it is for the player of this page, on the onion that is shown. The
   * server is already at the next one while the page still shows how this ended.
   */
  readOwnBurn(own: number, moment: Moment): number {
    const { result } = this.findOnion(moment);
    if (result?.endings[own === 0 ? 0 : 1] === "CRIED") return 1;
    const { length } = this.details.log;
    const number = this.#isLatestShown(moment) ? length - 1 : length;
    return this.#burns.get(number) ?? this.privateDetails?.burn ?? 0;
  }

  #isLatestShown({ seenStep }: Moment): boolean {
    const latest = this.details.log.at(-1);
    // After the last one, nobody clears the table.
    return (
      latest !== undefined &&
      (this.isDecided || seenStep < latest.step + onionTears.showSteps)
    );
  }

  findOnion(moment: Moment): Onion {
    const { seenStep } = moment;
    const { log, cuts } = this.details;
    const latest = log.at(-1);
    // The page hears of the end a bit before it shows it.
    if (latest && this.#isLatestShown(moment)) {
      const isOver = seenStep >= latest.step;
      return {
        cuts: latest.cuts,
        result: isOver ? latest : undefined,
        secondsOver: (seenStep - latest.step) / stepsPerSecond,
      };
    }
    return { cuts, secondsOver: 0 };
  }

  /** Whether the duel is over, apart from the last tears. */
  get isDecided(): boolean {
    return countTissues(this.details.log).includes(0);
  }

  findLook(position: 0 | 1, moment: Moment): Look {
    const { result } = this.findOnion(moment);
    const latest = this.details.log.at(-1);
    if (!result) {
      const isAhead = latest !== undefined && latest.step > moment.seenStep;
      return (isAhead ? latest : this.details).faces[position];
    }
    const ending: Ending = result.endings[position];
    if (ending === "CRIED") return "WEEPING";
    return ending === "CLOSED" ? "SHUT" : result.faces[position];
  }

  readTissues({ seenStep }: Moment): Pair<number> {
    return countTissues(this.details.log, seenStep);
  }

  /** In steps, until the knife comes down. Missing if it does not. */
  findStepsToCut(moment: Moment): number | undefined {
    const { cuts, result } = this.findOnion(moment);
    const next = cuts.at(-1);
    if (moment.phase !== "PLAYING" || result || next === undefined) {
      return undefined;
    }
    // Everybody has to be in time with their own step, like with every key.
    return next - moment.step;
  }

  /** How many slices lie on the table. */
  countSlices(moment: Moment): number {
    return this.findOnion(moment).cuts.filter((cut) => cut <= moment.step)
      .length;
  }
}
