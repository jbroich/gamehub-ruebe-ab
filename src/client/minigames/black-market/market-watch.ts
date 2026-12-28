import {
  type Bidding,
  blackMarket,
  type BlackMarketDetails,
  type BlackMarketPrivateDetails,
  findShowSteps,
  type Good,
  readPurses,
  type Sale,
  sumUp,
} from "../../../shared/minigames/black-market.ts";
import { type MovePawns, stepsPerSecond } from "../../../shared/movement.ts";
import type { Moment } from "../moment.ts";
import { OwnBidding } from "./own-bidding.ts";

/** A sale while everybody watches how it ends. */
export interface Scene {
  readonly sale: Sale;
  /** Since all bids were opened. */
  readonly seconds: number;
  /** How much of what was hidden is already out. */
  readonly outCount: number;
  /** Whether everybody knows what the crate was worth. */
  readonly isTotalKnown: boolean;
}

/** One thing in a crate, as far as this page may know it. */
export interface Slot {
  /** Missing as long as nobody has told. */
  readonly good?: Good;
  readonly secrecy: "PUBLIC" | "MINE" | "HIDDEN";
}

/** From the top of the picture to the ground, a crate needs so long. */
export const dropSeconds = 0.42;

const bidsSeconds = blackMarket.bidsShownSteps / stepsPerSecond;
const goodSeconds = blackMarket.goodShownSteps / stepsPerSecond;

/** When something that was hidden comes out, in seconds since the bids opened. */
export function outSecondsOf(index: number): number {
  return bidsSeconds + index * goodSeconds;
}

/** When everything is out. */
export function totalSecondsOf({ hidden }: Pick<Sale, "hidden">): number {
  return outSecondsOf(hidden.length);
}

/**
 * What this page knows about a round of Schwarzmarkt, and what of that is already
 * to be seen. The scene, the flat picture and the cards all ask here.
 */
export class MarketWatch {
  details: BlackMarketDetails;
  /** Missing for whoever only watches. */
  privateDetails: BlackMarketPrivateDetails | undefined;
  readonly #ownBidding = new OwnBidding();
  /** What this player saw in the crates before, to put it into the same slot. */
  readonly #glimpses = new Map<number, Good>();

  constructor(
    details: BlackMarketDetails,
    privateDetails?: BlackMarketPrivateDetails,
  ) {
    this.details = details;
    this.update(details, privateDetails);
  }

  update(
    details: BlackMarketDetails,
    privateDetails?: BlackMarketPrivateDetails,
  ): void {
    this.details = details;
    this.privateDetails = privateDetails;
    if (privateDetails?.glimpse) {
      this.#glimpses.set(details.log.length, privateDetails.glimpse);
    }
  }

  /** Pawns stand still, but this is where the page hears of its own keys. */
  readonly move: MovePawns = (pawns, inputs, step) => {
    const own = inputs[this.privateDetails?.position ?? -1];
    if (own) this.#ownBidding.note(step, own);
    return [...pawns];
  };

  /** The latest sale, until the next crate comes. */
  findScene({ seenStep }: Moment): Scene | undefined {
    const sale = this.details.log.findLast(({ step }) => step <= seenStep);
    if (!sale) return undefined;
    const { shown, hidden, step } = sale;
    const showSteps = findShowSteps(shown.length + hidden.length);
    if (seenStep >= step + showSteps) return undefined;
    const seconds = (seenStep - step) / stepsPerSecond;
    const outCount = hidden.filter(
      (_, index) => outSecondsOf(index) <= seconds,
    ).length;
    const isTotalKnown = seconds >= totalSecondsOf(sale);
    return { sale, seconds, outCount, isTotalKnown };
  }

  /**
   * A sale the page has already heard of, but does not show yet. Until then, the
   * crate has to stay where it is, although the server has none anymore.
   */
  findPendingSale({ seenStep }: Moment): Sale | undefined {
    const latest = this.details.log.at(-1);
    return latest && latest.step > seenStep ? latest : undefined;
  }

  /** What sticks out of the crate that is for sale. */
  findShown(moment: Moment): readonly Good[] | undefined {
    return this.findPendingSale(moment)?.shown ?? this.details.shown;
  }

  /** Whether everybody may know that somebody will not change their bid. */
  isDone(position: number, moment: Moment): boolean {
    if (this.findPendingSale(moment)) return true;
    return this.details.hasBid[position] ?? false;
  }

  /** The number of the crate everybody looks at, beginning with 0. */
  findCrate(moment: Moment): number {
    const sale = this.findPendingSale(moment) ?? this.findScene(moment)?.sale;
    if (sale) return this.details.log.indexOf(sale);
    return Math.min(this.details.log.length, blackMarket.crates.length - 1);
  }

  /** Everything in the crate, in the order in which it is shown. */
  findSlots(moment: Moment): Slot[] {
    const scene = this.findScene(moment);
    const glimpse = this.#glimpses.get(this.findCrate(moment));
    const shown = scene?.sale.shown ?? this.findShown(moment) ?? [];
    const slots = shown.map((good): Slot => ({ good, secrecy: "PUBLIC" }));
    if (shown.length === 0) return [];
    if (!scene) {
      const { hidden } = blackMarket.crates[this.findCrate(moment)] ?? {
        hidden: 0,
      };
      const first: Slot = glimpse
        ? { good: glimpse, secrecy: "MINE" }
        : { secrecy: "HIDDEN" };
      const others = Array.from({ length: hidden - 1 }, (): Slot => ({
        secrecy: "HIDDEN",
      }));
      return [...slots, first, ...others];
    }
    const { outCount } = scene;
    const order = sortHidden(scene.sale, glimpse);
    return [
      ...slots,
      ...order.map((good, index): Slot => {
        if (index < outCount) return { good, secrecy: "PUBLIC" };
        const isMine = index === 0 && glimpse !== undefined;
        return isMine ? { good, secrecy: "MINE" } : { secrecy: "HIDDEN" };
      }),
    ];
  }

  /** What everybody has. The price is gone before the goods are counted. */
  readPurses(moment: Moment): number[] {
    const { details } = this;
    const scene = this.findScene(moment);
    if (!scene) return readPurses(details, moment.seenStep);
    const { sale, isTotalKnown, seconds } = scene;
    if (isTotalKnown) return readPurses(details, sale.step);
    const purses = readPurses(details, sale.step - 1);
    if (sale.buyer === undefined || seconds < bidsSeconds) return purses;
    return purses.map((toads, position) =>
      position === sale.buyer ? toads - (sale.bids[position] ?? 0) : toads,
    );
  }

  /** The own bid while the crate is for sale. */
  readOwnBid(moment: Moment): Pick<Bidding, "bid" | "isDone"> | undefined {
    const { details, privateDetails } = this;
    if (!privateDetails || this.findTimeLeft(moment) === undefined) {
      return undefined;
    }
    const pending = this.findPendingSale(moment);
    if (pending) {
      return { bid: pending.bids[privateDetails.position] ?? 0, isDone: true };
    }
    const toads = readPurses(details)[privateDetails.position] ?? 0;
    return this.#ownBidding.read(details.opensAt, toads, privateDetails);
  }

  /** How much of the time to bid is left, from 1 to 0. */
  findTimeLeft(moment: Moment): number | undefined {
    const { log, opensAt } = this.details;
    if (moment.phase === "PLAYING" && this.findPendingSale(moment)) return 0;
    const isSoldOut = log.length >= blackMarket.crates.length;
    if (moment.phase !== "PLAYING" || isSoldOut) return undefined;
    if (moment.step < opensAt || this.findScene(moment)) return undefined;
    const { firstBiddingSteps, biddingSteps } = blackMarket;
    const length = log.length === 0 ? firstBiddingSteps : biddingSteps;
    return Math.max(0, 1 - (moment.step - opensAt) / length);
  }
}

/** Whatever this player has already seen comes out first. */
function sortHidden({ hidden }: Sale, glimpse: Good | undefined): Good[] {
  const seen = glimpse ? hidden.indexOf(glimpse) : -1;
  if (seen < 0) return [...hidden];
  return [glimpse as Good, ...hidden.filter((_, index) => index !== seen)];
}

/** What the buyer has gained, or lost if it is negative. */
export function findProfit(sale: Sale): number {
  return sumUp(sale) - (sale.bids[sale.buyer ?? -1] ?? 0);
}
