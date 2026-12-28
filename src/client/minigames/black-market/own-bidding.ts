import {
  type Bidding,
  type BlackMarketPrivateDetails,
  changeBid,
  newBidding,
} from "../../../shared/minigames/black-market.ts";
import type { Input } from "../../../shared/movement.ts";

/** Longer than any crate is for sale. */
const rememberedSteps = 300;
/**
 * If nothing was pressed for so long, the server has heard of everything. If it
 * still says something else, a message was lost, and the server is right.
 */
const settledSteps = 25;

/**
 * The own bid, as soon as a key is pressed. The server gets the same keys for the
 * same steps, so this hardly ever has to be corrected, but its answer takes as
 * long as the way there and back.
 */
export class OwnBidding {
  readonly #inputs = new Map<number, Input>();
  #latestStep = 0;

  /** Prediction repeats steps, always with the same input. */
  note(step: number, input: Input): void {
    this.#inputs.set(step, input);
    this.#latestStep = Math.max(this.#latestStep, step);
    this.#inputs.delete(this.#latestStep - rememberedSteps);
  }

  /** @param opensAt From this step on, keys count for the crate on sale. */
  read(
    opensAt: number,
    toads: number,
    { bid, isDone }: BlackMarketPrivateDetails,
  ): Pick<Bidding, "bid" | "isDone"> {
    if (isDone) return { bid, isDone };
    let bidding = newBidding;
    let changedAt = opensAt;
    for (let step = opensAt; step <= this.#latestStep; step++) {
      const input = this.#inputs.get(step);
      if (!input) continue;
      const next = changeBid(bidding, input, toads);
      if (next.bid !== bidding.bid || next.isDone !== bidding.isDone) {
        changedAt = step;
      }
      bidding = next;
    }
    const isSettled = this.#latestStep - changedAt > settledSteps;
    return isSettled ? { bid, isDone } : bidding;
  }
}
